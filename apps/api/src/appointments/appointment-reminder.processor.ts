import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Job } from 'bullmq';
import { AppointmentStatus, NotificationChannel } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

interface ReminderJob {
  appointmentId: string;
}

@Processor('appointment-reminders')
@Injectable()
export class AppointmentReminderProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<ReminderJob>): Promise<void> {
    if (job.name !== 'appointment-reminder') return;
    const appointment = await this.prisma.appointment.findFirst({
      where: {
        id: job.data.appointmentId,
        status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED] },
        slot: { startsAt: { gt: new Date() } },
      },
      select: {
        id: true,
        userId: true,
        requestId: true,
        slot: { select: { startsAt: true, post: { select: { name: true, timeZone: true } } } },
      },
    });
    if (!appointment) return;

    const date = new Intl.DateTimeFormat('pt-AO', {
      dateStyle: 'long',
      timeStyle: 'short',
      timeZone: appointment.slot.post.timeZone,
    }).format(appointment.slot.startsAt);
    const dedupeKey = `appointment-reminder-${appointment.id}`;
    await this.prisma.notification.upsert({
      where: { dedupeKey },
      update: {},
      create: {
        userId: appointment.userId,
        channel: NotificationChannel.IN_APP,
        dedupeKey,
        title: 'Lembrete de atendimento',
        message: `Tem um atendimento marcado para ${date} no ${appointment.slot.post.name}.`,
        payload: { appointmentId: appointment.id, requestId: appointment.requestId },
      },
    });
  }
}
