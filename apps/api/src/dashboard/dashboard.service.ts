import { Injectable } from '@nestjs/common';
import { QueueStatus, RequestStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [requestGroups, waitingEntries, posts, users, todaysAppointments] = await Promise.all([
      this.prisma.request.groupBy({ by: ['status'], where: { deletedAt: null }, _count: { _all: true } }),
      this.prisma.queueEntry.findMany({
        where: { status: QueueStatus.WAITING },
        select: { joinedAt: true },
        take: 10000,
      }),
      this.prisma.post.findMany({
        where: { isActive: true, deletedAt: null },
        select: {
          id: true,
          code: true,
          name: true,
          province: true,
          municipality: true,
          dailyCapacity: true,
          slots: {
            where: { startsAt: { gte: today, lt: tomorrow }, isOpen: true },
            select: { capacity: true, reservedCount: true },
          },
        },
        orderBy: [{ province: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.user.count({ where: { deletedAt: null, isActive: true } }),
      this.prisma.appointment.count({
        where: { slot: { startsAt: { gte: today, lt: tomorrow } }, status: { in: ['SCHEDULED', 'CONFIRMED'] } },
      }),
    ]);

    const requestsByStatus = Object.fromEntries(
      Object.values(RequestStatus).map((status) => [status, 0]),
    ) as Record<RequestStatus, number>;
    for (const group of requestGroups) requestsByStatus[group.status] = group._count._all;

    const now = Date.now();
    const averageWaitMinutes = waitingEntries.length
      ? Math.round(waitingEntries.reduce((total, entry) => total + (now - entry.joinedAt.getTime()) / 60_000, 0) / waitingEntries.length)
      : 0;

    return {
      generatedAt: new Date().toISOString(),
      activeUsers: users,
      appointmentsToday: todaysAppointments,
      waitingInQueue: waitingEntries.length,
      averageQueueAgeMinutes: averageWaitMinutes,
      requestsByStatus,
      posts: posts.map((post) => {
        const capacity = post.slots.reduce((total, slot) => total + slot.capacity, 0);
        const occupied = post.slots.reduce((total, slot) => total + slot.reservedCount, 0);
        return {
          id: post.id,
          code: post.code,
          name: post.name,
          province: post.province,
          municipality: post.municipality,
          dailyCapacity: post.dailyCapacity,
          scheduledCapacity: capacity,
          reserved: occupied,
          occupancyPercent: capacity ? Math.round((occupied / capacity) * 100) : 0,
        };
      }),
    };
  }
}
