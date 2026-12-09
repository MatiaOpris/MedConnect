import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { getAuthTokenTtlSeconds } from './auth.cookie';
import { loginThrottlerOptions } from './auth.throttle';
import { PasswordResetService } from './password-reset.service';
import { EmailService } from '../notifications/email.service';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    // Factory: variabilele de mediu se citesc la pornire (după ConfigModule), iar o valoare
    // invalidă pentru JWT_EXPIRES_IN / LOGIN_RATE_LIMIT oprește aplicația imediat.
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: process.env.JWT_SECRET || 'medconnect_dev_secret_jwt_key',
        signOptions: { expiresIn: getAuthTokenTtlSeconds() },
      }),
    }),
    ThrottlerModule.forRootAsync({ useFactory: loginThrottlerOptions }),
    // ConfigService pentru EmailService. Se folosește direct EmailService (nu NotificationsModule),
    // ca modulul de autentificare să nu pornească și worker-ul de remindere pentru programări.
    ConfigModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, PasswordResetService, EmailService],
  exports: [AuthService, JwtModule, PassportModule],
})
export class AuthModule {}
