import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      select: { id: true, channel: true, title: true, message: true, payload: true, readAt: true, sentAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markRead(userId: string, notificationId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    if (!updated.count) {
      const existing = await this.prisma.notification.findFirst({ where: { id: notificationId, userId }, select: { id: true } });
      if (!existing) throw new NotFoundException('Notificação não encontrada.');
    }
    return { message: 'Notificação marcada como lida.' };
  }

  async markAllRead(userId: string) {
    const updated = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { message: 'Todas as notificações foram marcadas como lidas.', updated: updated.count };
  }
}
