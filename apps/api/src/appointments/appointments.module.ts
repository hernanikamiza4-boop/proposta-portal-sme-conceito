import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AppointmentReminderProcessor } from './appointment-reminder.processor';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';

@Module({
	imports: [BullModule.registerQueue({ name: 'appointment-reminders' })],
	controllers: [AppointmentsController],
	providers: [AppointmentsService, AppointmentReminderProcessor],
	exports: [AppointmentsService],
})
export class AppointmentsModule {}
