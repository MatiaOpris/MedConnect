import { BadRequestException, Controller, Get, Post, Body, Param, UseGuards } from '@nestjs/common';
import { createSpecialtySchema } from './specialty.schema';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SpecialtiesService } from './specialties.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '@medconnect/shared';

@ApiTags('Specialități')
@Controller('specialties')
export class SpecialtiesController {
  constructor(private readonly specialtiesService: SpecialtiesService) {}

  @Get()
  @ApiOperation({ summary: 'Obține lista tuturor specialităților medicale' })
  async findAll() {
    return this.specialtiesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obține detalii despre o specialitate medicală' })
  async findOne(@Param('id') id: string) {
    return this.specialtiesService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Adaugă o nouă specialitate medicală (Doar Admin)' })
  async create(@Body() body: unknown) {
    const result = createSpecialtySchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => issue.message));
    }
    // Un nume duplicat ajunge la filtrul global ca P2002 -> 409
    return this.specialtiesService.create(result.data.name, result.data.description);
  }
}
