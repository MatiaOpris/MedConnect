import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { getAuthTokenTtlSeconds } from './auth.cookie';
import { loginThrottlerOptions } from './auth.throttle';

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
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService, JwtModule, PassportModule],
})
export class AuthModule {}
