import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  AppointmentStatus,
  QueueStatus,
  RequestStatus,
} from '@prisma/client';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import { BookAppointmentDto, CreateSlotDto } from './appointments.dto';

const ACTIVE_APPOINTMENT_STATUSES = [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED];

function getLocalDayBounds(date: Date, timeZone: string): { start: Date; end: Date } {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(dateParts.map((part) => [part.type, part.value]));
  const localMidnightAsUtc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day));
  const offsetText = new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value ?? 'GMT';
  const offsetMatch = /^GMT(?:([+-])(\d{1,2})(?::?(\d{2}))?)?$/.exec(offsetText);
  if (!offsetMatch) throw new BadRequestException('Fuso horário do posto inválido.');
  const sign = offsetMatch[1] === '-' ? -1 : 1;
  const offsetMinutes = sign * (Number(offsetMatch[2] ?? 0) * 60 + Number(offsetMatch[3] ?? 0));
  const start = new Date(localMidnightAsUtc - offsetMinutes * 60_000);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

@Injectable()
export class AppointmentsService {
  private readonly logger = new Logger(AppointmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue('appointment-reminders') private readonly reminders: Queue,
  ) {}

  listForUser(userId: string) {
    return this.prisma.appointment.findMany({
      where: { userId },
      include: {
        slot: { include: { post: { select: { id: true, code: true, name: true, address: true, province: true, municipality: true } }, service: { select: { id: true, code: true, name: true } } } },
        request: { select: { id: true, reference: true, status: true } },
      },
      orderBy: [{ slot: { startsAt: 'desc' } }],
      take: 100,
    });
  }

  listForStaff(date?: string, postId?: string) {
    const referenceDate = date ? new Date(`${date}T12:00:00.000Z`) : new Date();
    const post = postId
      ? this.prisma.post.findUnique({ where: { id: postId }, select: { timeZone: true } })
      : Promise.resolve(null);
    return post.then((selectedPost) => {
      const { start, end } = getLocalDayBounds(referenceDate, selectedPost?.timeZone ?? 'Africa/Luanda');
      return this.prisma.appointment.findMany({
        where: {
          status: { in: ACTIVE_APPOINTMENT_STATUSES },
          slot: {
            startsAt: { gte: start, lt: end },
            ...(postId ? { postId } : {}),
          },
        },
        select: {
          id: true,
          confirmationCode: true,
          status: true,
          slot: { select: { startsAt: true, endsAt: true, post: { select: { id: true, name: true, municipality: true } }, service: { select: { name: true } } } },
          user: { select: { id: true, nif: true, fullName: true, phone: true } },
          request: { select: { id: true, reference: true } },
        },
        orderBy: { slot: { startsAt: 'asc' } },
        take: 500,
      });
    });
  }

  async availableSlots(postId: string, serviceId: string, from: string, to: string) {
    const start = new Date(from);
    const end = new Date(to);
    if (start >= end || end.getTime() - start.getTime() > 62 * 24 * 60 * 60 * 1000) {
      throw new BadRequestException('O intervalo de pesquisa é inválido ou superior a 62 dias.');
    }
    const slots = await this.prisma.appointmentSlot.findMany({
      where: {
        postId,
        serviceId,
        isOpen: true,
        startsAt: { gte: start > new Date() ? start : new Date(), lt: end },
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        capacity: true,
        reservedCount: true,
      },
      orderBy: { startsAt: 'asc' },
    });
    return slots.filter((slot) => slot.reservedCount < slot.capacity);
  }

  async createSlot(dto: CreateSlotDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (startsAt <= new Date() || endsAt <= startsAt) {
      throw new BadRequestException('O horário deve ser futuro e terminar depois de começar.');
    }
    const relation = await this.prisma.postService.findUnique({
      where: { postId_serviceId: { postId: dto.postId, serviceId: dto.serviceId } },
      select: { post: { select: { isActive: true, deletedAt: true, dailyCapacity: true, timeZone: true } }, service: { select: { isActive: true, deletedAt: true } } },
    });
    if (!relation || !relation.post.isActive || relation.post.deletedAt || !relation.service.isActive || relation.service.deletedAt) {
      throw new BadRequestException('Serviço e posto não estão ativos ou associados.');
    }
    const { start: dayStart, end: dayEnd } = getLocalDayBounds(startsAt, relation.post.timeZone);
    return this.prisma.$transaction(async (transaction) => {
      const overlap = await transaction.appointmentSlot.findFirst({
        where: {
          postId: dto.postId,
          serviceId: dto.serviceId,
          startsAt: { lt: endsAt },
          endsAt: { gt: startsAt },
        },
        select: { id: true },
      });
      if (overlap) throw new BadRequestException('Este serviço já tem um horário sobreposto neste posto.');

      const existingCapacity = await transaction.appointmentSlot.aggregate({
        where: { postId: dto.postId, startsAt: { gte: dayStart, lt: dayEnd } },
        _sum: { capacity: true },
      });
      if ((existingCapacity._sum.capacity ?? 0) + dto.capacity > relation.post.dailyCapacity) {
        throw new BadRequestException('A capacidade total do dia excede o limite definido para este posto.');
      }
      return transaction.appointmentSlot.create({
        data: { postId: dto.postId, serviceId: dto.serviceId, startsAt, endsAt, capacity: dto.capacity },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async book(userId: string, dto: BookAppointmentDto) {
    const request = await this.prisma.request.findFirst({
      where: { id: dto.requestId, ownerId: userId, status: RequestStatus.APPROVED, deletedAt: null },
      select: { id: true, serviceId: true, postId: true },
    });
    if (!request) throw new BadRequestException('Só é possível agendar pedidos aprovados.');

    const slot = await this.prisma.appointmentSlot.findUnique({
      where: { id: dto.slotId },
      select: { id: true, postId: true, serviceId: true, startsAt: true, capacity: true, isOpen: true },
    });
    if (!slot || slot.postId !== request.postId || slot.serviceId !== request.serviceId || slot.startsAt <= new Date() || !slot.isOpen) {
      throw new BadRequestException('Horário indisponível para este pedido.');
    }

    const confirmationCode = this.confirmationCode();
    const appointment = await this.prisma.$transaction(async (transaction) => {
      const reserved = await transaction.appointmentSlot.updateMany({
        where: { id: slot.id, isOpen: true, reservedCount: { lt: slot.capacity } },
        data: { reservedCount: { increment: 1 } },
      });
      if (reserved.count !== 1) throw new BadRequestException('Este horário acabou de ficar indisponível.');

      const requestUpdated = await transaction.request.updateMany({
        where: { id: request.id, ownerId: userId, status: RequestStatus.APPROVED },
        data: { status: RequestStatus.SCHEDULED },
      });
      if (requestUpdated.count !== 1) throw new BadRequestException('O pedido já foi agendado.');

      const queueUpdated = await transaction.queueEntry.updateMany({
        where: { requestId: request.id, status: { in: [QueueStatus.WAITING, QueueStatus.INVITED] } },
        data: { status: QueueStatus.SCHEDULED },
      });
      if (queueUpdated.count !== 1) throw new BadRequestException('A entrada na fila já não está disponível.');

      const created = await transaction.appointment.create({
        data: { requestId: request.id, slotId: slot.id, userId, confirmationCode },
      });
      await transaction.requestStatusHistory.create({
        data: { requestId: request.id, status: RequestStatus.SCHEDULED, changedBy: userId },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'APPOINTMENT_BOOKED', entity: 'Appointment', entityId: created.id },
      });
      await transaction.notification.create({
        data: {
          userId,
          title: 'Agendamento confirmado',
          message: `O seu atendimento foi marcado para ${slot.startsAt.toISOString()}. Código: ${confirmationCode}.`,
          payload: { appointmentId: created.id, requestId: request.id },
        },
      });
      return created;
    });
    await this.scheduleReminder(appointment.id, slot.startsAt);
    return appointment;
  }

  async cancel(userId: string, appointmentId: string, reason?: string) {
    return this.prisma.$transaction(async (transaction) => {
      const appointment = await transaction.appointment.findFirst({
        where: { id: appointmentId, userId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        select: { id: true, requestId: true, slotId: true },
      });
      if (!appointment) throw new NotFoundException('Agendamento ativo não encontrado.');

      const cancelled = await transaction.appointment.updateMany({
        where: { id: appointment.id, userId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        data: { status: AppointmentStatus.CANCELLED, cancelledAt: new Date(), cancellationReason: reason?.trim() },
      });
      if (cancelled.count !== 1) throw new BadRequestException('Este agendamento já foi alterado.');

      const released = await transaction.appointmentSlot.updateMany({
        where: { id: appointment.slotId, reservedCount: { gt: 0 } },
        data: { reservedCount: { decrement: 1 } },
      });
      if (released.count !== 1) throw new BadRequestException('Não foi possível libertar a capacidade do horário.');

      const requestUpdated = await transaction.request.updateMany({
        where: { id: appointment.requestId, status: RequestStatus.SCHEDULED },
        data: { status: RequestStatus.APPROVED },
      });
      if (requestUpdated.count !== 1) throw new BadRequestException('O pedido associado já não está agendado.');
      const queueUpdated = await transaction.queueEntry.updateMany({
        where: { requestId: appointment.requestId, status: QueueStatus.SCHEDULED },
        data: { status: QueueStatus.WAITING },
      });
      if (queueUpdated.count !== 1) throw new BadRequestException('A fila associada já não está disponível.');
      await transaction.requestStatusHistory.create({
        data: { requestId: appointment.requestId, status: RequestStatus.APPROVED, changedBy: userId, note: 'Agendamento cancelado.' },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'APPOINTMENT_CANCELLED', entity: 'Appointment', entityId: appointment.id },
      });
      await transaction.notification.create({
        data: { userId, title: 'Agendamento cancelado', message: 'A sua marcação foi cancelada e a vaga foi libertada.', payload: { requestId: appointment.requestId } },
      });
      return { message: 'Agendamento cancelado e horário libertado.' };
    });
  }

  async reschedule(userId: string, appointmentId: string, newSlotId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const oldAppointment = await transaction.appointment.findFirst({
        where: { id: appointmentId, userId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        include: { slot: { select: { id: true, postId: true, serviceId: true } } },
      });
      if (!oldAppointment) throw new NotFoundException('Agendamento ativo não encontrado.');
      if (oldAppointment.slotId === newSlotId) throw new BadRequestException('Escolha um horário diferente.');

      const newSlot = await transaction.appointmentSlot.findUnique({
        where: { id: newSlotId },
        select: { id: true, postId: true, serviceId: true, startsAt: true, capacity: true, isOpen: true },
      });
      if (!newSlot || newSlot.postId !== oldAppointment.slot.postId || newSlot.serviceId !== oldAppointment.slot.serviceId || newSlot.startsAt <= new Date() || !newSlot.isOpen) {
        throw new BadRequestException('O novo horário não é válido para este agendamento.');
      }

      const reserved = await transaction.appointmentSlot.updateMany({
        where: { id: newSlot.id, isOpen: true, reservedCount: { lt: newSlot.capacity } },
        data: { reservedCount: { increment: 1 } },
      });
      if (reserved.count !== 1) throw new BadRequestException('O novo horário acabou de ficar indisponível.');

      const moved = await transaction.appointment.updateMany({
        where: { id: oldAppointment.id, userId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        data: { status: AppointmentStatus.RESCHEDULED },
      });
      if (moved.count !== 1) throw new BadRequestException('Este agendamento já foi alterado.');

      const released = await transaction.appointmentSlot.updateMany({
        where: { id: oldAppointment.slotId, reservedCount: { gt: 0 } },
        data: { reservedCount: { decrement: 1 } },
      });
      if (released.count !== 1) throw new BadRequestException('Não foi possível libertar o horário anterior.');

      const created = await transaction.appointment.create({
        data: {
          requestId: oldAppointment.requestId,
          slotId: newSlot.id,
          userId,
          confirmationCode: this.confirmationCode(),
        },
      });
      await transaction.requestStatusHistory.create({
        data: { requestId: oldAppointment.requestId, status: RequestStatus.SCHEDULED, changedBy: userId, note: 'Agendamento reagendado.' },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'APPOINTMENT_RESCHEDULED', entity: 'Appointment', entityId: created.id },
      });
      await transaction.notification.create({
        data: {
          userId,
          title: 'Agendamento reagendado',
          message: `O seu atendimento foi alterado para ${newSlot.startsAt.toISOString()}. Código: ${created.confirmationCode}.`,
          payload: { appointmentId: created.id, requestId: oldAppointment.requestId },
        },
      });
      return created;
    });
  }

  async complete(appointmentId: string, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const appointment = await transaction.appointment.findFirst({
        where: { id: appointmentId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        select: { id: true, userId: true, requestId: true, slot: { select: { startsAt: true } } },
      });
      if (!appointment) throw new NotFoundException('Agendamento activo não encontrado.');
      if (appointment.slot.startsAt > new Date()) throw new BadRequestException('O horário ainda não começou.');
      const changed = await transaction.appointment.updateMany({
        where: { id: appointmentId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        data: { status: AppointmentStatus.COMPLETED },
      });
      if (!changed.count) throw new BadRequestException('Este agendamento já foi actualizado.');
      const requestChanged = await transaction.request.updateMany({
        where: { id: appointment.requestId, status: RequestStatus.SCHEDULED },
        data: { status: RequestStatus.COMPLETED, completedAt: new Date() },
      });
      if (!requestChanged.count) throw new BadRequestException('O pedido associado já não está agendado.');
      const queueChanged = await transaction.queueEntry.updateMany({
        where: { requestId: appointment.requestId, status: QueueStatus.SCHEDULED },
        data: { status: QueueStatus.SERVED },
      });
      if (!queueChanged.count) throw new BadRequestException('A entrada associada já não está na fila.');
      await transaction.requestStatusHistory.create({
        data: { requestId: appointment.requestId, status: RequestStatus.COMPLETED, changedBy: actorId },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'APPOINTMENT_COMPLETED', entity: 'Appointment', entityId: appointmentId },
      });
      await transaction.notification.create({
        data: { userId: appointment.userId, title: 'Atendimento concluído', message: 'O atendimento do seu pedido foi concluído.', payload: { requestId: appointment.requestId, appointmentId } },
      });
      return { message: 'Atendimento concluído.' };
    });
  }

  async markNoShow(appointmentId: string, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const appointment = await transaction.appointment.findFirst({
        where: { id: appointmentId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        select: { id: true, userId: true, requestId: true, slot: { select: { startsAt: true } } },
      });
      if (!appointment) throw new NotFoundException('Agendamento activo não encontrado.');
      if (appointment.slot.startsAt > new Date()) throw new BadRequestException('O horário ainda não começou.');
      const changed = await transaction.appointment.updateMany({
        where: { id: appointmentId, status: { in: ACTIVE_APPOINTMENT_STATUSES } },
        data: { status: AppointmentStatus.NO_SHOW },
      });
      if (!changed.count) throw new BadRequestException('Este agendamento já foi actualizado.');
      const requestChanged = await transaction.request.updateMany({
        where: { id: appointment.requestId, status: RequestStatus.SCHEDULED },
        data: { status: RequestStatus.APPROVED },
      });
      if (!requestChanged.count) throw new BadRequestException('O pedido associado já não está agendado.');
      const queueChanged = await transaction.queueEntry.updateMany({
        where: { requestId: appointment.requestId, status: QueueStatus.SCHEDULED },
        data: { status: QueueStatus.WAITING },
      });
      if (!queueChanged.count) throw new BadRequestException('A entrada associada já não está na fila.');
      await transaction.requestStatusHistory.create({
        data: { requestId: appointment.requestId, status: RequestStatus.APPROVED, changedBy: actorId, note: 'Utente não compareceu ao atendimento.' },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'APPOINTMENT_NO_SHOW', entity: 'Appointment', entityId: appointmentId },
      });
      await transaction.notification.create({
        data: { userId: appointment.userId, title: 'Atendimento não realizado', message: 'O sistema registou a sua ausência. O pedido voltou para a fila virtual.', payload: { requestId: appointment.requestId, appointmentId } },
      });
      return { message: 'Ausência registada e pedido devolvido à fila.' };
    });
  }

  private confirmationCode(): string {
    return `SME-${randomBytes(4).toString('hex').toUpperCase()}`;
  }

  private async scheduleReminder(appointmentId: string, startsAt: Date): Promise<void> {
    try {
      await this.reminders.add('appointment-reminder', { appointmentId }, {
        jobId: `appointment-reminder-${appointmentId}`,
        delay: Math.max(0, startsAt.getTime() - Date.now() - 24 * 60 * 60 * 1000),
        attempts: 3,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: 1000,
        removeOnFail: 10_000,
      });
    } catch (error) {
      this.logger.error(`Não foi possível agendar o lembrete do agendamento ${appointmentId}.`, error);
    }
  }
}
