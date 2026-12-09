import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { EOL } from 'node:os';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../notifications/email.service';
import { hashPassword } from './auth.password';

export const FORGOT_PASSWORD_MESSAGE =
  'Dacă există un cont pentru această adresă, vei primi un email cu instrucțiuni.';
export const RESET_PASSWORD_SUCCESS_MESSAGE = 'Parola a fost schimbată. Te poți autentifica.';
export const INVALID_RESET_TOKEN_MESSAGE = 'Link-ul de resetare este invalid sau a expirat.';

const DEFAULT_TTL_MINUTES = 30;
const TOKEN_BYTES = 32;

/** Durata de viață a link-ului (`PASSWORD_RESET_TTL_MINUTES`, implicit 30). */
export function getPasswordResetTtlMinutes(): number {
  const raw = process.env.PASSWORD_RESET_TTL_MINUTES?.trim();
  if (!raw) return DEFAULT_TTL_MINUTES;
  const minutes = Number(raw);
  if (!Number.isInteger(minutes) || minutes < 1) {
    throw new Error(
      `PASSWORD_RESET_TTL_MINUTES invalid: "${raw}". Folosește un număr întreg pozitiv de minute.`,
    );
  }
  return minutes;
}

/** În baza de date ajunge doar acest hash; tokenul în clar există doar în email. */
export function hashResetToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

function frontendUrl(): string {
  return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly ttlMinutes: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {
    // Citit la pornire: o valoare invalidă oprește aplicația, nu prima cerere.
    this.ttlMinutes = getPasswordResetTtlMinutes();
  }

  /**
   * Clientul primește mereu același mesaj, indiferent dacă emailul există. Trimiterea
   * emailului (partea lentă și variabilă) nu este așteptată, ca timpul de răspuns să nu
   * dezvăluie existența contului; eșecul ei doar se loghează.
   */
  async requestReset(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, firstName: true },
    });
    if (!user) return;

    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const expiresAt = new Date(Date.now() + this.ttlMinutes * 60_000);

    // Un singur link activ pe cont: cererile anterioare nefolosite devin invalide.
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashResetToken(token), expiresAt },
      }),
    ]);

    const link = `${frontendUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    this.email
      .sendEmail({
        to: user.email,
        subject: 'Resetarea parolei - MedConnect',
        text: [
          `Bună ziua, ${user.firstName},`,
          '',
          'Am primit o cerere de resetare a parolei pentru contul tău MedConnect.',
          `Pentru a seta o parolă nouă, deschide link-ul de mai jos. Expiră în ${this.ttlMinutes} min și poate fi folosit o singură dată:`,
          link,
          '',
          'Dacă nu tu ai făcut cererea, ignoră acest email; parola ta rămâne neschimbată.',
        ].join(EOL),
      })
      .catch((e: unknown) => {
        const reason = e instanceof Error ? e.message : String(e);
        this.logger.error(`Emailul de resetare a parolei nu a putut fi trimis (utilizatorul ${user.id}): ${reason}`);
      });
  }

  /**
   * Tokenul se consumă atomic (update condiționat pe `usedAt: null`): din două cereri
   * concurente cu același link, doar una schimbă parola.
   */
  async resetPassword(token: string, password: string): Promise<void> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashResetToken(token) },
      select: { id: true, userId: true, usedAt: true, expiresAt: true },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
    }

    // argon2 rulează în afara tranzacției, ca să nu țină conexiunea ocupată.
    const passwordHash = await hashPassword(password);

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException(INVALID_RESET_TOKEN_MESSAGE);
      }
      await tx.passwordResetToken.deleteMany({
        where: { userId: record.userId, usedAt: null },
      });
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
    });
  }
}
