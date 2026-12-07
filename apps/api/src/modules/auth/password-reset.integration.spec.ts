import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { EmailService } from '../notifications/email.service';
import { AuthModule } from './auth.module';
import { hashResetToken } from './password-reset.service';

/**
 * Fluxul complet de resetare a parolei pe PostgreSQL real, prin HTTP (EmailService mock).
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('POST /api/auth/forgot-password + /reset-password (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const email = `reset-${runId}@test.invalid`;
  const oldPassword = 'Parola123';
  const newPassword = 'ParolaNoua456';
  const FORGOT_MESSAGE = 'Dacă există un cont pentru această adresă, vei primi un email cu instrucțiuni.';
  const INVALID = 'Link-ul de resetare este invalid sau a expirat.';
  const emailService = { sendEmail: jest.fn().mockResolvedValue(undefined) };
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const rateLimitEnv = process.env.LOGIN_RATE_LIMIT;

  const lastToken = (): string => {
    const calls = emailService.sendEmail.mock.calls;
    const text: string = calls[calls.length - 1][0].text;
    const match = /reset-password\?token=([A-Za-z0-9_-]+)/.exec(text);
    if (!match) throw new Error('link lipsă în email');
    return match[1];
  };

  beforeAll(async () => {
    process.env.LOGIN_RATE_LIMIT = '1000';
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(EmailService)
      .useValue(emailService)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const res = await http()
      .post('/api/auth/register/patient')
      .send({ email, password: oldPassword, firstName: 'Ion', lastName: 'Popescu', gdprConsent: true });
    expect(res.status).toBe(201);
  });

  beforeEach(() => emailService.sendEmail.mockClear());

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    await prisma.$disconnect();
    if (rateLimitEnv === undefined) delete process.env.LOGIN_RATE_LIMIT;
    else process.env.LOGIN_RATE_LIMIT = rateLimitEnv;
  });

  it('același răspuns 200 pentru email existent și inexistent; email doar pentru contul real', async () => {
    const missing = await http()
      .post('/api/auth/forgot-password')
      .send({ email: `nimeni-${runId}@test.invalid` });
    expect(missing.status).toBe(200);
    expect(missing.body).toEqual({ message: FORGOT_MESSAGE });
    expect(emailService.sendEmail).not.toHaveBeenCalled();

    const existing = await http()
      .post('/api/auth/forgot-password')
      .send({ email: `  ${email.toUpperCase()} ` });
    expect(existing.status).toBe(200);
    expect(existing.body).toEqual(missing.body);
    expect(emailService.sendEmail).toHaveBeenCalledTimes(1);
    expect(emailService.sendEmail.mock.calls[0][0].to).toBe(email);
  });

  it('400 pentru email invalid', async () => {
    const res = await http().post('/api/auth/forgot-password').send({ email: 'nu-este-email' });
    expect(res.status).toBe(400);
  });

  it('flux complet: forgot → reset → login cu parola nouă; link-ul nu mai poate fi refolosit', async () => {
    await http().post('/api/auth/forgot-password').send({ email }).expect(200);
    const first = lastToken();
    await http().post('/api/auth/forgot-password').send({ email }).expect(200);
    const token = lastToken();
    expect(token).not.toBe(first);

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    const stored = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });
    expect(stored).toHaveLength(1);
    expect(stored[0].tokenHash).toBe(hashResetToken(token));

    // Cererea nouă a invalidat link-ul anterior.
    const old = await http().post('/api/auth/reset-password').send({ token: first, password: newPassword });
    expect(old.status).toBe(400);
    expect(old.body.message).toBe(INVALID);

    const weak = await http().post('/api/auth/reset-password').send({ token, password: 'slaba' });
    expect(weak.status).toBe(400);

    const reset = await http().post('/api/auth/reset-password').send({ token, password: newPassword });
    expect(reset.status).toBe(200);
    expect(reset.body).toEqual({ message: 'Parola a fost schimbată. Te poți autentifica.' });

    const updated = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(updated.passwordHash).toMatch(/^\$argon2id\$/);

    await http().post('/api/auth/login').send({ email, password: newPassword }).expect(200);
    await http().post('/api/auth/login').send({ email, password: oldPassword }).expect(401);

    const again = await http().post('/api/auth/reset-password').send({ token, password: 'AltaParola789' });
    expect(again.status).toBe(400);
    expect(again.body.message).toBe(INVALID);
  });

  it('link expirat → 400', async () => {
    await http().post('/api/auth/forgot-password').send({ email }).expect(200);
    const token = lastToken();
    await prisma.passwordResetToken.update({
      where: { tokenHash: hashResetToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    const res = await http().post('/api/auth/reset-password').send({ token, password: 'AltaParola789' });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe(INVALID);
  });

  it('cereri concurente cu același link: doar una reușește', async () => {
    await http().post('/api/auth/forgot-password').send({ email }).expect(200);
    const token = lastToken();

    const results = await Promise.all(
      ['Concurent111', 'Concurent222', 'Concurent333'].map((password) =>
        http().post('/api/auth/reset-password').send({ token, password }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 400, 400]);
  });
});
