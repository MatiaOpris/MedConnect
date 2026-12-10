import {
  Controller,
  Post,
  Get,
  Body,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { AUTH_COOKIE_NAME, authCookieBaseOptions, authCookieOptions } from './auth.cookie';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  RegisterPatientInput,
  RegisterDoctorInput,
  LoginInput,
  registerPatientSchema,
  registerDoctorSchema,
  loginSchema,
} from '@medconnect/shared';
import { parseBody } from '../../common/validation/parse-body';
import {
  PasswordResetService,
  FORGOT_PASSWORD_MESSAGE,
  RESET_PASSWORD_SUCCESS_MESSAGE,
} from './password-reset.service';
import { forgotPasswordSchema, resetPasswordSchema } from './password-reset.schemas';

@ApiTags('Autentificare')
@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private passwordResetService: PasswordResetService,
  ) {}

  private setAuthCookie(res: Response, token: string) {
    res.cookie(AUTH_COOKIE_NAME, token, authCookieOptions());
  }

  @Post('register/patient')
  @ApiOperation({ summary: 'Înregistrare cont de pacient' })
  async registerPatient(
    @Body() body: RegisterPatientInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const validated = registerPatientSchema.parse(body);
    const result = await this.authService.registerPatient(validated);
    this.setAuthCookie(res, result.token);
    return { user: result.user, message: 'Înregistrare realizată cu succes' };
  }

  @Post('register/doctor')
  @ApiOperation({ summary: 'Înregistrare cont de medic (în așteptare aprobare)' })
  async registerDoctor(
    @Body() body: RegisterDoctorInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const validated = registerDoctorSchema.parse(body);
    const result = await this.authService.registerDoctor(validated);
    this.setAuthCookie(res, result.token);
    return {
      user: result.user,
      message: 'Cererea de înregistrare a medicului a fost trimisă spre aprobare către administrator.',
    };
  }

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Autentificare utilizator' })
  async login(
    @Body() body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const validated = loginSchema.parse(body);
    const result = await this.authService.login(validated);
    this.setAuthCookie(res, result.token);
    return { user: result.user, message: 'Autentificare reușită' };
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deconectare utilizator' })
  async logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(AUTH_COOKIE_NAME, authCookieBaseOptions());
    return { message: 'Deconectare efectuată cu succes' };
  }

  @Post('forgot-password')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cerere de resetare a parolei (link trimis prin email)' })
  async forgotPassword(@Body() body: unknown) {
    const { email } = parseBody(forgotPasswordSchema, body);
    await this.passwordResetService.requestReset(email);
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  @Post('reset-password')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Setarea parolei noi cu link-ul de resetare' })
  async resetPassword(@Body() body: unknown) {
    const { token, password } = parseBody(resetPasswordSchema, body);
    await this.passwordResetService.resetPassword(token, password);
    return { message: RESET_PASSWORD_SUCCESS_MESSAGE };
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Profilul utilizatorului autentificat curent' })
  getProfile(@CurrentUser() user: any) {
    return { user };
  }
}
