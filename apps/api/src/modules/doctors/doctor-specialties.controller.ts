import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, doctorSpecialtyInputSchema } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { DoctorSpecialtiesService } from './doctor-specialties.service';

@ApiTags('Medici')
@Controller('doctors/me/specialties')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class DoctorSpecialtiesController {
  constructor(private readonly doctorSpecialtiesService: DoctorSpecialtiesService) {}

  @Get()
  @ApiOperation({ summary: 'Specialties of the logged in doctor' })
  list(@CurrentUser('id') userId: string) {
    return this.doctorSpecialtiesService.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Add a specialty from the existing list' })
  add(@CurrentUser('id') userId: string, @Body() body: unknown) {
    const { specialtyId } = parseBody(doctorSpecialtyInputSchema, body);
    return this.doctorSpecialtiesService.add(userId, specialtyId);
  }

  @Delete(':specialtyId')
  @ApiOperation({ summary: 'Remove a specialty (the last one cannot be removed)' })
  remove(@CurrentUser('id') userId: string, @Param('specialtyId') specialtyId: string) {
    return this.doctorSpecialtiesService.remove(userId, specialtyId);
  }
}
