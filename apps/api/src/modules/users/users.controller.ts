import { BadRequestException, Controller, Delete, Get, Put, Body, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { updateProfileSchema } from '@medconnect/shared';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AUTH_COOKIE_NAME, authCookieBaseOptions } from '../auth/auth.cookie';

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
  @ApiOperation({ summary: 'Actualizare dosar medical propriu (Pacient)' })
  async updateMedicalRecord(
    @CurrentUser('id') userId: string,
    @Body() body: { allergies: string[]; chronicConditions: string[]; currentMedications: string[] },
  ) {
    return this.usersService.updateMedicalRecord(userId, body);
  }

  @Get('me/export')
  @ApiOperation({ summary: 'Export date personale (GDPR)' })
  async exportData(@CurrentUser('id') userId: string) {
    return this.usersService.exportUserData(userId);
  }

  @Delete('me')
  @ApiOperation({ summary: 'Ștergere definitivă cont' })
  async deleteAccount(@CurrentUser('id') userId: string, @Res({ passthrough: true }) res: Response) {
    const result = await this.usersService.deleteAccount(userId);
    res.clearCookie(AUTH_COOKIE_NAME, authCookieBaseOptions());
    return result;
  }

}
