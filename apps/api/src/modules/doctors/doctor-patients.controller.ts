import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { MedicalRecordsService } from '../medical-records/medical-records.service';

@ApiTags('Medici')
@Controller('doctors/patients')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class DoctorPatientsController {
  constructor(private readonly medicalRecordsService: MedicalRecordsService) {}

  @Get(':patientId/medical-record')
  @ApiOperation({ summary: 'Medical record of a patient who has an active or completed appointment with the doctor' })
  getMedicalRecord(@CurrentUser('id') userId: string, @Param('patientId') patientId: string) {
    return this.medicalRecordsService.getForViewer({ id: userId, role: UserRole.DOCTOR }, patientId);
  }
}
