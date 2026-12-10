import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../../database/prisma.service';
import { AUTH_COOKIE_NAME } from '../auth.cookie';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        (request: Request) => {
          // 1. Try httpOnly cookie
          if (request?.cookies && request.cookies[AUTH_COOKIE_NAME]) {
            return request.cookies[AUTH_COOKIE_NAME];
          }
          // 2. Fallback to Authorization: Bearer
          return ExtractJwt.fromAuthHeaderAsBearerToken()(request);
        },
      ]),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'medconnect_dev_secret_jwt_key',
    });
  }

  /**
   * Un cont șters (anonimizat, `deletedAt` setat) nu mai are sesiune validă: `null` → 401,
   * chiar dacă token-ul emis înainte de ștergere nu a expirat încă.
   */
  async validate(payload: { sub: string; email: string; role: string }) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        gdprConsent: true,
      },
    });
    return user;
  }
}
