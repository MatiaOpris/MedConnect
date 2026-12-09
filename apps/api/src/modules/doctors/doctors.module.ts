import { Module } from '@nestjs/common';
import { MedicalRecordsModule } from '../medical-records/medical-records.module';
import { DoctorsService } from './doctors.service';
import { DoctorsController } from './doctors.controller';
import { DoctorBreaksController } from './doctor-breaks.controller';
import { DoctorBreaksService } from './doctor-breaks.service';
import { DoctorLeavesController } from './doctor-leaves.controller';
import { DoctorLeavesService } from './doctor-leaves.service';
import { AvailabilityController } from './availability.controller';
import { AvailabilityService } from './availability.service';
import { DoctorSpecialtiesController } from './doctor-specialties.controller';
import { DoctorSpecialtiesService } from './doctor-specialties.service';
import { DoctorProfileController } from './doctor-profile.controller';
import { DoctorProfileService } from './doctor-profile.service';
import { ConsultationTypesController } from './consultation-types.controller';
import { ConsultationTypesService } from './consultation-types.service';

import { WeeklyScheduleController } from './weekly-schedule.controller';
import { WeeklyScheduleService } from './weekly-schedule.service';
import { DoctorPatientsController } from './doctor-patients.controller';

@Module({
  imports: [MedicalRecordsModule],
  controllers: [
    DoctorBreaksController,
    DoctorLeavesController,
    DoctorProfileController,
    DoctorsController,
    DoctorSpecialtiesController,
    ConsultationTypesController,
    WeeklyScheduleController,
    AvailabilityController,
    DoctorPatientsController,
  ],
  providers: [DoctorBreaksService, DoctorLeavesService, 
    DoctorsService,
    DoctorProfileService,
    DoctorSpecialtiesService,
    ConsultationTypesService,
    WeeklyScheduleService,
    AvailabilityService,
  ],
  exports: [DoctorsService],
})
export class DoctorsModule {}
