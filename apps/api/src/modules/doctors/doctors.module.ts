import { Module } from '@nestjs/common';
import { DoctorsService } from './doctors.service';
import { DoctorsController } from './doctors.controller';
import { ConsultationTypesController } from './consultation-types.controller';
import { ConsultationTypesService } from './consultation-types.service';

@Module({
  controllers: [DoctorsController, ConsultationTypesController],
  providers: [DoctorsService, ConsultationTypesService],
  exports: [DoctorsService],
})
export class DoctorsModule {}
