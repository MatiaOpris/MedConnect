import { BadRequestException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from '../notifications/email.service';
import { parseBody } from '../../common/validation/parse-body';
import {
  INVALID_RESET_TOKEN_MESSAGE,
  PasswordResetService,
  getPasswordResetTtlMinutes,
  hashResetToken,
} from './password-reset.service';
import { forgotPasswordSchema, resetPasswordSchema } from './password-reset.schemas';

const USER = { id: 'user-1', email: 'ana@test.invalid', firstName: 'Ana' };

function setup() {
  const tokens = {
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    create: jest.fn().mockResolvedValue({}),
    findUnique: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
  };
  const users = {
    findUnique: jest.fn(),
    update: jest.fn().mockResolvedValue({}),
  };
  const tx = { passwordResetToken: tokens, user: users };
  const prisma = {
    user: users,
    passwordResetToken: tokens,
    $transaction: jest.fn(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (t: typeof tx) => unknown)(tx),
    ),
  };
  const email = { sendEmail: jest.fn().mockResolvedValue(undefined) };
  const service = new PasswordResetService(
    prisma as unknown as PrismaService,
    email as unknown as EmailService,
  );
  return { service, prisma, tokens, users, email };
}

/** Extrage tokenul în clar din link-ul trimis prin email. */
function tokenFromEmail(email: { sendEmail: jest.Mock }): string {
  const text: string = email.sendEmail.mock.calls[0][0].text;
  const match = /reset-password\?token=([A-Za-z0-9_-]+)/.exec(text);
  if (!match) throw new Error('link lipsă în email');
  return match[1];
}

describe('PasswordResetService.requestReset', () => {
  const envUrl = process.env.FRONTEND_URL;
  afterEach(() => {
    if (envUrl === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = envUrl;
  });

  it('email inexistent: nu creează token și nu trimite email', async () => {
    const { service, users, tokens, email } = setup();
    users.findUnique.mockResolvedValue(null);

    await expect(service.requestReset('nimeni@test.invalid')).resolves.toBeUndefined();
    expect(tokens.create).not.toHaveBeenCalled();
    expect(email.sendEmail).not.toHaveBeenCalled();
  });

  it('email existent: același rezultat (fără enumerare), token nou trimis prin email', async () => {
    const { service, users, email } = setup();
    users.findUnique.mockResolvedValue(USER);

    await expect(service.requestReset(USER.email)).resolves.toBeUndefined();
    expect(email.sendEmail).toHaveBeenCalledTimes(1);
    expect(email.sendEmail.mock.calls[0][0]).toMatchObject({
      to: USER.email,
      subject: 'Resetarea parolei - MedConnect',
    });
  });

  it('stochează doar SHA-256 al tokenului, nu tokenul în clar', async () => {
    const { service, users, tokens, email } = setup();
    users.findUnique.mockResolvedValue(USER);

    await service.requestReset(USER.email);
    const token = tokenFromEmail(email);
    const data = tokens.create.mock.calls[0][0].data;

    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    expect(data.tokenHash).toBe(hashResetToken(token));
    expect(data.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(tokens.create.mock.calls)).not.toContain(token);
  });

  it('link-ul folosește FRONTEND_URL, iar expirarea PASSWORD_RESET_TTL_MINUTES (implicit 30)', async () => {
    process.env.FRONTEND_URL = 'https://app.example.test/';
    const { service, users, tokens, email } = setup();
    users.findUnique.mockResolvedValue(USER);

    const before = Date.now();
    await service.requestReset(USER.email);
    const after = Date.now();

    const token = tokenFromEmail(email);
    expect(email.sendEmail.mock.calls[0][0].text).toContain(
      `https://app.example.test/reset-password?token=${token}`,
    );
    const expiresAt: Date = tokens.create.mock.calls[0][0].data.expiresAt;
    expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30 * 60_000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(after + 30 * 60_000);
  });

  it('invalidează tokenurile anterioare nefolosite ale utilizatorului', async () => {
    const { service, users, tokens } = setup();
    users.findUnique.mockResolvedValue(USER);

    await service.requestReset(USER.email);
    expect(tokens.deleteMany).toHaveBeenCalledWith({ where: { userId: USER.id, usedAt: null } });
  });

  it('eșecul emailului se loghează și nu ajunge la client', async () => {
    const { service, users, email } = setup();
    users.findUnique.mockResolvedValue(USER);
    email.sendEmail.mockRejectedValue(new Error('SMTP indisponibil'));
    const logSpy = jest
      .spyOn((service as unknown as { logger: { error: () => void } }).logger, 'error')
      .mockImplementation(() => undefined);

    await expect(service.requestReset(USER.email)).resolves.toBeUndefined();
    await new Promise((r) => setImmediate(r));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('SMTP indisponibil'));
    expect(logSpy).not.toHaveBeenCalledWith(expect.stringContaining(USER.email));
  });
});

describe('PasswordResetService.resetPassword', () => {
  const token = 'token-de-test';
  const validRecord = () => ({
    id: 'tok-1',
    userId: USER.id,
    usedAt: null,
    expiresAt: new Date(Date.now() + 10 * 60_000),
  });

  it('caută tokenul după hash și setează parola nouă cu argon2id', async () => {
    const { service, tokens, users } = setup();
    tokens.findUnique.mockResolvedValue(validRecord());

    await service.resetPassword(token, 'ParolaNoua1');

    expect(tokens.findUnique.mock.calls[0][0].where).toEqual({ tokenHash: hashResetToken(token) });
    const { passwordHash } = users.update.mock.calls[0][0].data;
    expect(users.update.mock.calls[0][0].where).toEqual({ id: USER.id });
    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(await argon2.verify(passwordHash, 'ParolaNoua1')).toBe(true);
  });

  it('consumă tokenul atomic (usedAt null) și invalidează celelalte tokenuri ale userului', async () => {
    const { service, tokens } = setup();
    tokens.findUnique.mockResolvedValue(validRecord());

    await service.resetPassword(token, 'ParolaNoua1');

    const claim = tokens.updateMany.mock.calls[0][0];
    expect(claim.where).toMatchObject({ id: 'tok-1', usedAt: null });
    expect(claim.data.usedAt).toBeInstanceOf(Date);
    expect(tokens.deleteMany).toHaveBeenCalledWith({ where: { userId: USER.id, usedAt: null } });
  });

  it.each([
    ['inexistent', null],
    ['expirat', { ...validRecord(), expiresAt: new Date(Date.now() - 1000) }],
    ['deja folosit', { ...validRecord(), usedAt: new Date() }],
  ])('token %s → 400, parola nu se schimbă', async (_name, record) => {
    const { service, tokens, users } = setup();
    tokens.findUnique.mockResolvedValue(record);

    const err = await service.resetPassword(token, 'ParolaNoua1').catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.message).toBe(INVALID_RESET_TOKEN_MESSAGE);
    expect(users.update).not.toHaveBeenCalled();
  });

  it('cerere concurentă care a consumat deja tokenul → 400, parola nu se schimbă', async () => {
    const { service, tokens, users } = setup();
    tokens.findUnique.mockResolvedValue(validRecord());
    tokens.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.resetPassword(token, 'ParolaNoua1')).rejects.toThrow(INVALID_RESET_TOKEN_MESSAGE);
    expect(users.update).not.toHaveBeenCalled();
  });
});

describe('getPasswordResetTtlMinutes', () => {
  const env = process.env.PASSWORD_RESET_TTL_MINUTES;
  afterEach(() => {
    if (env === undefined) delete process.env.PASSWORD_RESET_TTL_MINUTES;
    else process.env.PASSWORD_RESET_TTL_MINUTES = env;
  });

  it('implicit 30, altfel citește variabila', () => {
    delete process.env.PASSWORD_RESET_TTL_MINUTES;
    expect(getPasswordResetTtlMinutes()).toBe(30);
    process.env.PASSWORD_RESET_TTL_MINUTES = '15';
    expect(getPasswordResetTtlMinutes()).toBe(15);
  });

  it.each(['0', '-5', '2.5', 'abc'])('valoarea %p → eroare la pornire', (value) => {
    process.env.PASSWORD_RESET_TTL_MINUTES = value;
    expect(() => getPasswordResetTtlMinutes()).toThrow('PASSWORD_RESET_TTL_MINUTES invalid');
  });
});

describe('scheme Zod pentru resetarea parolei', () => {
  it('emailul se normalizează ca la login', () => {
    expect(parseBody(forgotPasswordSchema, { email: '  Ana@Test.INVALID ' })).toEqual({
      email: 'ana@test.invalid',
    });
  });

  it.each([
    ['prea scurtă', 'Ab1'],
    ['fără majusculă', 'parola123'],
    ['fără cifră', 'ParolaNoua'],
  ])('parolă slabă (%s) → 400', (_name, password) => {
    expect(() => parseBody(resetPasswordSchema, { token: 'abc', password })).toThrow(BadRequestException);
  });

  it('token lipsă → 400', () => {
    expect(() => parseBody(resetPasswordSchema, { password: 'ParolaNoua1' })).toThrow(BadRequestException);
  });
});
