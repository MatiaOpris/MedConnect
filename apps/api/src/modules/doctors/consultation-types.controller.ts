import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  UserRole,
  consultationTypeInputSchema,
  updateConsultationTypeSchema,
} from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { ConsultationTypesService } from './consultation-types.service';

@ApiTags('Medici')
@Controller('doctors/me/consultation-types')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class ConsultationTypesController {
  constructor(private readonly consultationTypesService: ConsultationTypesService) {}

  @Get()
  @ApiOperation({ summary: 'Tipurile de consultație ale medicului autentificat' })
  list(@CurrentUser('id') userId: string) {
    return this.consultationTypesService.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Adaugă un tip de consultație (tip, durată în minute, preț)' })
  create(@CurrentUser('id') userId: string, @Body() body: unknown) {
    return this.consultationTypesService.create(
      userId,
      parseBody(consultationTypeInputSchema, body),
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Modifică durata și/sau prețul unui tip de consultație' })
  update(@CurrentUser('id') userId: string, @Param('id') id: string, @Body() body: unknown) {
    return this.consultationTypesService.update(
      userId,
      id,
      parseBody(updateConsultationTypeSchema, body),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Șterge un tip de consultație (doar dacă nu are programări viitoare)' })
  remove(@CurrentUser('id') userId: string, @Param('id') id: string) {
    return this.consultationTypesService.remove(userId, id);
  }
}
