import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AppointmentStatus, QueueStatus, RequestStatus, RoleCode } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { DocumentStorageService, UploadedDocumentFile } from './document-storage.service';
import { CreateRequestDto } from './requests.dto';

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentStorageService,
  ) {}

  listForUser(userId: string) {
    return this.prisma.request.findMany({
      where: { ownerId: userId, deletedAt: null },
      select: {
        id: true,
        reference: true,
        status: true,
        paymentRef: true,
        paymentAmount: true,
        submittedAt: true,
        createdAt: true,
        updatedAt: true,
        service: { select: { id: true, code: true, name: true, category: true } },
        post: { select: { id: true, code: true, name: true, province: true, municipality: true } },
        statusHistory: { orderBy: { createdAt: 'asc' }, select: { status: true, note: true, createdAt: true } },
        appointments: {
          where: { status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED] } },
          select: { id: true, confirmationCode: true, status: true, slot: { select: { startsAt: true, endsAt: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  listForStaff(status?: string) {
    const validStatuses = Object.values(RequestStatus) as string[];
    if (status && !validStatuses.includes(status)) throw new BadRequestException('Estado de pedido inválido.');
    return this.prisma.request.findMany({
      where: {
        deletedAt: null,
        ...(status ? { status: status as RequestStatus } : {}),
      },
      select: {
        id: true,
        reference: true,
        status: true,
        paymentRef: true,
        submittedAt: true,
        createdAt: true,
        owner: { select: { id: true, nif: true, fullName: true } },
        service: { select: { id: true, name: true, category: true } },
        post: { select: { id: true, name: true, province: true, municipality: true } },
      },
      orderBy: [{ createdAt: 'asc' }],
      take: 200,
    });
  }

  async detailForUser(userId: string, requestId: string) {
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, ownerId: userId, deletedAt: null },
      include: {
        service: true,
        post: true,
        documents: { orderBy: { createdAt: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        appointments: { include: { slot: true }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!request) throw new NotFoundException('Pedido não encontrado.');
    return {
      ...request,
      documents: request.documents.map((document) => ({ ...document, sizeBytes: document.sizeBytes.toString() })),
    };
  }

  uploadDocument(userId: string, requestId: string, file?: UploadedDocumentFile) {
    return this.documents.upload(userId, requestId, file);
  }

  async resubmitDocuments(userId: string, requestId: string) {
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, ownerId: userId, deletedAt: null, status: RequestStatus.DOCUMENTS_REQUESTED },
      select: { id: true },
    });
    if (!request) throw new NotFoundException('Pedido sem solicitação de documentos activa.');
    const documentCount = await this.prisma.requestDocument.count({ where: { requestId } });
    if (!documentCount) throw new BadRequestException('Anexe pelo menos um documento antes de reenviar.');

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, ownerId: userId, status: RequestStatus.DOCUMENTS_REQUESTED },
        data: { status: RequestStatus.UNDER_REVIEW },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Actualize a página.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.UNDER_REVIEW, changedBy: userId, note: 'Documentação reenviada pelo utente.' },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'REQUEST_DOCUMENTS_RESUBMITTED', entity: 'Request', entityId: requestId },
      });
      await transaction.notification.create({
        data: { userId, title: 'Documentos enviados', message: 'A documentação foi reenviada e o pedido voltou para análise.', payload: { requestId } },
      });
    });
    return { message: 'Documentos reenviados para análise.' };
  }

  downloadDocument(userId: string, documentId: string) {
    return this.documents.download(userId, documentId);
  }

  async create(userId: string, dto: CreateRequestDto) {
    const service = await this.prisma.service.findFirst({
      where: {
        id: dto.serviceId,
        isActive: true,
        deletedAt: null,
        posts: { some: { postId: dto.postId, post: { isActive: true, deletedAt: null } } },
      },
      select: { id: true },
    });
    if (!service) throw new BadRequestException('Serviço indisponível neste posto.');

    const reference = `SME-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    return this.prisma.$transaction(async (transaction) => {
      const request = await transaction.request.create({
        data: {
          reference,
          ownerId: userId,
          serviceId: dto.serviceId,
          postId: dto.postId,
          statusHistory: { create: { status: RequestStatus.DRAFT, changedBy: userId } },
        },
        select: { id: true, reference: true, status: true, createdAt: true },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'REQUEST_CREATED', entity: 'Request', entityId: request.id },
      });
      return request;
    });
  }

  async submit(userId: string, requestId: string) {
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, ownerId: userId, deletedAt: null },
      select: { id: true, reference: true, status: true, service: { select: { fee: true } } },
    });
    if (!request) throw new NotFoundException('Pedido não encontrado.');
    if (request.status !== RequestStatus.DRAFT) throw new BadRequestException('Este pedido já foi submetido.');

    const paymentRef = `RUPE-SIM-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const now = new Date();
    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: request.id, ownerId: userId, status: RequestStatus.DRAFT },
        data: {
          status: RequestStatus.SUBMITTED,
          paymentRef,
          paymentAmount: request.service.fee,
          submittedAt: now,
        },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Atualize a página.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.SUBMITTED, changedBy: userId, note: 'Referência RUPE simulada gerada.' },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'REQUEST_SUBMITTED', entity: 'Request', entityId: requestId },
      });
      await transaction.notification.create({
        data: {
          userId,
          title: 'Pedido submetido',
          message: `O pedido ${request.reference} foi submetido. Use a referência RUPE simulada para confirmar o pagamento de demonstração.`,
          payload: { requestId, paymentRef },
        },
      });
    });
    return { message: 'Pedido submetido.', paymentRef, amount: request.service.fee };
  }

  async simulatePayment(userId: string, requestId: string) {
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, ownerId: userId, deletedAt: null },
      select: { id: true, status: true },
    });
    if (!request) throw new NotFoundException('Pedido não encontrado.');
    if (request.status !== RequestStatus.SUBMITTED) throw new BadRequestException('Este pedido não aguarda pagamento.');

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, ownerId: userId, status: RequestStatus.SUBMITTED },
        data: { status: RequestStatus.PAID },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Atualize a página.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.PAID, changedBy: userId, note: 'Pagamento de demonstração confirmado.' },
      });
      await transaction.auditLog.create({
        data: { actorId: userId, action: 'SIMULATED_PAYMENT_CONFIRMED', entity: 'Request', entityId: requestId },
      });
      await transaction.notification.create({
        data: { userId, title: 'Pagamento confirmado', message: 'O pagamento de demonstração foi confirmado. O pedido seguirá para análise.', payload: { requestId } },
      });
    });
    return { message: 'Pagamento de demonstração confirmado.' };
  }

  async startReview(requestId: string, actorId: string, roles: RoleCode[]) {
    await this.assertPostAssignment(requestId, actorId, roles);
    await this.transition(requestId, RequestStatus.PAID, RequestStatus.UNDER_REVIEW, actorId);
    return { message: 'Pedido colocado em análise.' };
  }

  async approve(requestId: string, actorId: string, roles: RoleCode[]) {
    await this.assertPostAssignment(requestId, actorId, roles);
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, deletedAt: null, status: RequestStatus.UNDER_REVIEW },
      select: { id: true, ownerId: true, serviceId: true, postId: true },
    });
    if (!request) throw new NotFoundException('Pedido em análise não encontrado.');
    if (!request.postId) throw new BadRequestException('O pedido não tem posto de atendimento associado.');
    const postId = request.postId;

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, status: RequestStatus.UNDER_REVIEW },
        data: { status: RequestStatus.APPROVED, approvedAt: new Date() },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Atualize a página.');
      await transaction.queueEntry.create({
        data: {
          requestId,
          userId: request.ownerId,
          postId,
          serviceId: request.serviceId,
          status: QueueStatus.WAITING,
        },
      });
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.APPROVED, changedBy: actorId },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'REQUEST_APPROVED', entity: 'Request', entityId: requestId },
      });
      await transaction.notification.create({
        data: { userId: request.ownerId, title: 'Pedido aprovado', message: 'O seu pedido foi aprovado e entrou na fila virtual. Acompanhe a sua posição e os horários disponíveis.', payload: { requestId } },
      });
    });
    return { message: 'Pedido aprovado e colocado na fila virtual.' };
  }

  async reject(requestId: string, actorId: string, reason: string, roles: RoleCode[]) {
    await this.assertPostAssignment(requestId, actorId, roles);
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, deletedAt: null, status: { in: [RequestStatus.PAID, RequestStatus.UNDER_REVIEW] } },
      select: { id: true, ownerId: true },
    });
    if (!request) throw new NotFoundException('Pedido elegível para rejeição não encontrado.');
    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, status: { in: [RequestStatus.PAID, RequestStatus.UNDER_REVIEW] } },
        data: { status: RequestStatus.REJECTED, rejectionReason: reason.trim() },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Atualize a página.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.REJECTED, changedBy: actorId, note: reason.trim() },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'REQUEST_REJECTED', entity: 'Request', entityId: requestId, metadata: { reason: reason.trim() } },
      });
      await transaction.notification.create({
        data: { userId: request.ownerId, title: 'Pedido rejeitado', message: `O pedido foi rejeitado. Motivo: ${reason.trim()}`, payload: { requestId } },
      });
    });
    return { message: 'Pedido rejeitado.' };
  }

  async requestDocuments(requestId: string, actorId: string, message: string, roles: RoleCode[]) {
    await this.assertPostAssignment(requestId, actorId, roles);
    const request = await this.prisma.request.findFirst({
      where: { id: requestId, deletedAt: null, status: RequestStatus.UNDER_REVIEW },
      select: { id: true, ownerId: true },
    });
    if (!request) throw new NotFoundException('Pedido em análise não encontrado.');
    const note = message.trim();
    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, status: RequestStatus.UNDER_REVIEW },
        data: { status: RequestStatus.DOCUMENTS_REQUESTED },
      });
      if (updated.count !== 1) throw new BadRequestException('O estado do pedido foi alterado. Actualize a página.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: RequestStatus.DOCUMENTS_REQUESTED, changedBy: actorId, note },
      });
      await transaction.notification.create({
        data: {
          userId: request.ownerId,
          title: 'Documentos necessários',
          message: note,
          payload: { requestId },
        },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'REQUEST_DOCUMENTS_REQUESTED', entity: 'Request', entityId: requestId },
      });
    });
    return { message: 'Documentos solicitados ao utente.' };
  }

  private async transition(requestId: string, from: RequestStatus, to: RequestStatus, actorId: string) {
    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.request.updateMany({
        where: { id: requestId, deletedAt: null, status: from },
        data: { status: to },
      });
      if (updated.count !== 1) throw new NotFoundException('Pedido não encontrado no estado esperado.');
      await transaction.requestStatusHistory.create({
        data: { requestId, status: to, changedBy: actorId },
      });
      await transaction.auditLog.create({
        data: { actorId, action: 'REQUEST_REVIEW_STARTED', entity: 'Request', entityId: requestId },
      });
      const request = await transaction.request.findUniqueOrThrow({ where: { id: requestId }, select: { ownerId: true } });
      await transaction.notification.create({
        data: { userId: request.ownerId, title: 'Pedido em análise', message: 'A equipa técnica iniciou a análise do seu pedido.', payload: { requestId } },
      });
    });
  }

  private async assertPostAssignment(requestId: string, actorId: string, roles: RoleCode[]) {
    if (roles.includes(RoleCode.ADMINISTRATOR)) return;
    if (!roles.some((role) => role === RoleCode.TECHNICIAN || role === RoleCode.POST_MANAGER)) return;

    const request = await this.prisma.request.findFirst({
      where: { id: requestId, deletedAt: null },
      select: { postId: true },
    });
    if (!request?.postId) throw new NotFoundException('Pedido ou posto não encontrado.');

    const assignment = await this.prisma.userPostAssignment.findUnique({
      where: { userId_postId: { userId: actorId, postId: request.postId } },
      select: { postId: true },
    });
    if (!assignment) throw new ForbiddenException('Não está atribuído ao posto deste pedido.');
  }
}
