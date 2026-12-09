import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { DoctorsService } from './doctors.service';
import { DoctorSearchInput, doctorSearchSchema } from '@medconnect/shared';

@ApiTags('Medici')
@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get('search')
  @ApiOperation({ summary: 'Căutare medici aprobați după nume, specialitate, oraș și tip de consultație' })
  async search(@Query() query: DoctorSearchInput) {
    const validated = doctorSearchSchema.parse(query);
    return this.doctorsService.searchDoctors(validated);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Vizualizare profil complet medic' })
  async getProfile(@Param('id') id: string) {
    return this.doctorsService.getDoctorProfile(id);
  }
}
