import { Module } from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { AppointmentsController } from './appointments.controller';
import { VideoModule } from '../video/video.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';

@Module({
  imports: [VideoModule, NotificationsModule],
  controllers: [AppointmentsController, PaymentsController],
  providers: [AppointmentsService, PaymentsService],
  exports: [AppointmentsService],
})
export class AppointmentsModule {}
