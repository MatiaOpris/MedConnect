import { BadRequestException, Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { updateProfileSchema, UserRole } from '@medconnect/shared';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { updateMedicalRecordSchema } from './medical-record.schema';

@ApiTags('Utilizatori')
@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Vizualizare profil detaliat utilizator conectat' })
  async getProfile(@CurrentUser('id') userId: string) {
    return this.usersService.getProfile(userId);
  }

  @Put('profile')
  @ApiOperation({ summary: 'Editare date de contact (fără poză)' })
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() body: unknown,
  ) {
    const result = updateProfileSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues[0].message);
    }
    return this.usersService.updateContactInfo(userId, result.data);
  }

  @Put('medical-record')
  @UseGuards(RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Actualizare dosar medical propriu (Pacient)' })
  async updateMedicalRecord(
    @CurrentUser('id') userId: string,
    @Body() body: unknown,
  ) {
    const result = updateMedicalRecordSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => issue.message));
    }
    return this.usersService.updateMedicalRecord(userId, result.data);
  }
}
