import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, updateDoctorProfileSchema } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { DoctorProfileService } from './doctor-profile.service';

@ApiTags('Medici')
@Controller('doctors/me')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class DoctorProfileController {
  constructor(private readonly doctorProfileService: DoctorProfileService) {}

  @Get()
  @ApiOperation({ summary: 'Own profile of the logged in doctor' })
  getMine(@CurrentUser('id') userId: string) {
    return this.doctorProfileService.getMine(userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Edit own profile (clinic, city, experience, description)' })
  updateMine(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.doctorProfileService.updateMine(userId, parseBody(updateDoctorProfileSchema, body));
  }
}
