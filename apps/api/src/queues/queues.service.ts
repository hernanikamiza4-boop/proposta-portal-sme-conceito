import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationChannel, QueueStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class QueuesService {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string) {
    const entries = await this.prisma.queueEntry.findMany({
      where: { userId, status: { in: [QueueStatus.WAITING, QueueStatus.INVITED] } },
      include: {
        post: { select: { id: true, code: true, name: true, province: true, municipality: true } },
        service: { select: { id: true, code: true, name: true, estimatedDurationMinutes: true } },
        request: { select: { id: true, reference: true, status: true } },
      },
      orderBy: [{ joinedAt: 'asc' }],
    });

    return Promise.all(entries.map(async (entry) => {
      const ahead = await this.prisma.queueEntry.count({
        where: {
          postId: entry.postId,
          serviceId: entry.serviceId,
          status: QueueStatus.WAITING,
          OR: [
            { priority: { gt: entry.priority } },
            { priority: entry.priority, sequence: { lt: entry.sequence } },
          ],
        },
      });
      return {
        id: entry.id,
        status: entry.status,
        joinedAt: entry.joinedAt,
        position: ahead + 1,
        estimatedWaitMinutes: ahead * entry.service.estimatedDurationMinutes,
        post: entry.post,
        service: entry.service,
        request: entry.request,
      };
    }));
  }

  listForStaff(postId?: string) {
    return this.prisma.queueEntry.findMany({
      where: {
        status: { in: [QueueStatus.WAITING, QueueStatus.INVITED] },
        ...(postId ? { postId } : {}),
      },
      select: {
        id: true,
        priority: true,
        status: true,
        joinedAt: true,
        user: { select: { id: true, nif: true, fullName: true } },
        post: { select: { id: true, code: true, name: true, province: true, municipality: true } },
        service: { select: { id: true, code: true, name: true, estimatedDurationMinutes: true } },
        request: { select: { id: true, reference: true, status: true } },
      },
      orderBy: [{ priority: 'desc' }, { sequence: 'asc' }],
      take: 500,
    });
  }

  async setPriority(entryId: string, priority: number, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.queueEntry.updateMany({
        where: { id: entryId, status: QueueStatus.WAITING },
        data: { priority },
      });
      if (!updated.count) throw new NotFoundException('Entrada de fila activa não encontrada.');
      await transaction.auditLog.create({
        data: { actorId, action: 'QUEUE_PRIORITY_UPDATED', entity: 'QueueEntry', entityId: entryId, metadata: { priority } },
      });
      return transaction.queueEntry.findUnique({ where: { id: entryId }, select: { id: true, priority: true, status: true } });
    });
  }

  async invite(entryId: string, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const entry = await transaction.queueEntry.findFirst({
        where: { id: entryId, status: QueueStatus.WAITING },
        select: { id: true, userId: true, requestId: true, service: { select: { name: true } }, post: { select: { name: true } } },
      });
      if (!entry) throw new NotFoundException('Entrada de fila não encontrada.');
      const changed = await transaction.queueEntry.updateMany({
        where: { id: entryId, status: QueueStatus.WAITING },
        data: { status: QueueStatus.INVITED },
      });
      if (!changed.count) throw new BadRequestException('Esta entrada de fila já foi actualizada.');
      await transaction.notification.create({
        data: {
          userId: entry.userId,
          channel: NotificationChannel.IN_APP,
          title: 'Convocação para agendamento',
          message: `O seu pedido de ${entry.service.name} foi chamado pelo ${entry.post.name}. Consulte os horários disponíveis.`,
          payload: { requestId: entry.requestId },
        },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'QUEUE_ENTRY_INVITED', entity: 'QueueEntry', entityId: entryId },
      });
      return { message: 'Utente convocado e notificado.' };
    });
  }

  async release(entryId: string, actorId: string) {
    return this.prisma.$transaction(async (transaction) => {
      const entry = await transaction.queueEntry.findFirst({
        where: { id: entryId, status: { in: [QueueStatus.WAITING, QueueStatus.INVITED] } },
        select: { id: true, userId: true, requestId: true, status: true },
      });
      if (!entry) throw new NotFoundException('Entrada de fila activa não encontrada.');
      if (entry.status === QueueStatus.WAITING) return { message: 'O utente já está em espera na fila.' };
      const changed = await transaction.queueEntry.updateMany({
        where: { id: entryId, status: QueueStatus.INVITED },
        data: { status: QueueStatus.WAITING },
      });
      if (!changed.count) throw new NotFoundException('Convocação já actualizada.');
      await transaction.notification.create({
        data: { userId: entry.userId, title: 'Convocação actualizada', message: 'A sua convocação foi libertada. Mantém a posição na fila virtual.', payload: { requestId: entry.requestId } },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'QUEUE_INVITATION_RELEASED', entity: 'QueueEntry', entityId: entryId },
      });
      return { message: 'Convocação libertada; utente devolvido à fila.' };
    });
  }
}
