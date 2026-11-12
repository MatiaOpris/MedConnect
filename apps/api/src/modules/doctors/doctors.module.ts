import { Module } from '@nestjs/common';
import { DoctorsService } from './doctors.service';
import { DoctorsController } from './doctors.controller';
import { DoctorSpecialtiesController } from './doctor-specialties.controller';
import { DoctorSpecialtiesService } from './doctor-specialties.service';
import { DoctorProfileController } from './doctor-profile.controller';
import { DoctorProfileService } from './doctor-profile.service';
import { ConsultationTypesController } from './consultation-types.controller';
import { ConsultationTypesService } from './consultation-types.service';

import { WeeklyScheduleController } from './weekly-schedule.controller';
import { WeeklyScheduleService } from './weekly-schedule.service';

@Module({
  controllers: [DoctorsController, DoctorSpecialtiesController, ConsultationTypesController, WeeklyScheduleController],
  providers: [DoctorsService, DoctorSpecialtiesService, ConsultationTypesService, WeeklyScheduleService],
  controllers: [DoctorProfileController, DoctorsController, ConsultationTypesController, WeeklyScheduleController],
  providers: [DoctorsService, DoctorProfileService, ConsultationTypesService, WeeklyScheduleService],
  exports: [DoctorsService],
})
export class DoctorsModule {}
