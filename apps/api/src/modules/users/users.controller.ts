import { Controller, Get, Put, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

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
    @Body() body: { firstName?: string; lastName?: string; phoneNumber?: string },
  ) {
    return this.usersService.updateContactInfo(userId, body);
  }

  @Put('medical-record')
  @ApiOperation({ summary: 'Actualizare dosar medical propriu (Pacient)' })
  async updateMedicalRecord(
    @CurrentUser('id') userId: string,
    @Body() body: { allergies: string[]; chronicConditions: string[]; currentMedications: string[] },
  ) {
    return this.usersService.updateMedicalRecord(userId, body);
  }
}
