import { Controller, Get, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { DoctorsService } from './doctors.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole, DoctorSearchInput, UpdateWeeklyScheduleInput, doctorSearchSchema, updateWeeklyScheduleSchema } from '@medconnect/shared';

@ApiTags('Medici')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get('search')
  @ApiOperation({ summary: 'Căutare medici aprobați după nume, specialitate, oraș' })
  async search(@Query() query: DoctorSearchInput) {
    const validated = doctorSearchSchema.parse(query);
    return this.doctorsService.searchDoctors(validated);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Vizualizare profil complet medic' })
  async getProfile(@Param('id') id: string) {
    return this.doctorsService.getDoctorProfile(id);
  }

  @Put('schedule')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Actualizare orar săptămânal medic' })
  async updateSchedule(
    @CurrentUser('id') userId: string,
    @Body() body: UpdateWeeklyScheduleInput,
  ) {
    const validated = updateWeeklyScheduleSchema.parse(body);
    return this.doctorsService.updateSchedule(userId, validated);
  }
}
