import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { AppointmentNotificationsService } from './appointment-notifications.service';

@Module({
  providers: [EmailService, AppointmentNotificationsService],
  exports: [EmailService, AppointmentNotificationsService],
})
export class NotificationsModule {}
