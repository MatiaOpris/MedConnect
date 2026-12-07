import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Res, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { z } from 'zod';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';
import { AUTH_COOKIE_NAME, authCookieBaseOptions } from '../auth/auth.cookie';
import { AccountService, exportFileName } from './account.service';

export const deleteAccountSchema = z.object({
  password: z
    .string({ required_error: 'Parola este obligatorie.', invalid_type_error: 'Parola este obligatorie.' })
    .min(1, 'Parola este obligatorie.'),
});

@ApiTags('Utilizatori')
@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get('export')
  @ApiOperation({ summary: 'Export date personale (GDPR) în format JSON descărcabil' })
  async exportData(
    @CurrentUser('id') userId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const now = new Date();
    const data = await this.accountService.exportData(userId, now);
    res.setHeader('Content-Disposition', `attachment; filename="${exportFileName(now)}"`);
    res.setHeader('Cache-Control', 'no-store');
    return data;
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ștergere cont propriu (Pacient) cu anonimizarea istoricului medical' })
  async deleteAccount(
    @CurrentUser('id') userId: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { password } = parseBody(deleteAccountSchema, body);
    const result = await this.accountService.deleteAccount(userId, password);
    res.clearCookie(AUTH_COOKIE_NAME, authCookieBaseOptions());
    return result;
  }
}
