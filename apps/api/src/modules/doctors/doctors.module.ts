import { Module } from '@nestjs/common';
import { DoctorsService } from './doctors.service';
import { DoctorsController } from './doctors.controller';
import { ConsultationTypesController } from './consultation-types.controller';
import { ConsultationTypesService } from './consultation-types.service';

import { WeeklyScheduleController } from './weekly-schedule.controller';
import { WeeklyScheduleService } from './weekly-schedule.service';

@Module({
  controllers: [DoctorsController, ConsultationTypesController, WeeklyScheduleController],
  providers: [DoctorsService, ConsultationTypesService, WeeklyScheduleService],
  exports: [DoctorsService],
})
export class DoctorsModule {}
