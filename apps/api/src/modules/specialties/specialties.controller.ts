import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SpecialtiesService } from './specialties.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { UserRole, createSpecialtySchema, updateSpecialtySchema } from '@medconnect/shared';

@ApiTags('Specialități')
@Controller('specialties')
export class SpecialtiesController {
  constructor(private readonly specialtiesService: SpecialtiesService) {}

  @Get()
  @ApiOperation({ summary: 'List of all medical specialties' })
  async findAll() {
    return this.specialtiesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Details of one specialty' })
  async findOne(@Param('id') id: string) {
    return this.specialtiesService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Add a specialty (admin only)' })
  async create(@Body() body: unknown) {
    const { name, description } = parseBody(createSpecialtySchema, body);
    return this.specialtiesService.create(name, description ?? undefined);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Edit name or description of a specialty (admin only)' })
  async update(@Param('id') id: string, @Body() body: unknown) {
    return this.specialtiesService.update(id, parseBody(updateSpecialtySchema, body));
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Delete a specialty that nobody uses (admin only)' })
  async remove(@Param('id') id: string) {
    return this.specialtiesService.remove(id);
  }
}
