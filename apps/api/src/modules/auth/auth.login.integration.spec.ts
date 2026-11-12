import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { AuthModule } from './auth.module';
import { getAuthTokenTtlMs } from './auth.cookie';

/**
 * POST /api/auth/login, /me și /logout pe PostgreSQL real, prin HTTP.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('POST /api/auth/login (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const email = `login-${runId}@test.invalid`;
  const password = 'Parola123';
  const login = '/api/auth/login';
  const GENERIC = 'Email sau parolă incorectă.';
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const setCookie = (res: request.Response) =>
    ((res.headers['set-cookie'] as unknown as string[]) ?? []).join(';');

  const rateLimitEnv = process.env.LOGIN_RATE_LIMIT;

  beforeAll(async () => {
    // Testele de aici fac multe login-uri de pe același IP; limitarea are test separat.
    process.env.LOGIN_RATE_LIMIT = '1000';
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const res = await http()
      .post('/api/auth/register/patient')
      .send({ email, password, firstName: 'Ion', lastName: 'Popescu', gdprConsent: true });
    expect(res.status).toBe(201);
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid`, mode: 'insensitive' } } });
    await prisma.$disconnect();
    if (rateLimitEnv === undefined) delete process.env.LOGIN_RATE_LIMIT;
    else process.env.LOGIN_RATE_LIMIT = rateLimitEnv;
  });

  it('200: cookie HttpOnly/SameSite=Lax cu Max-Age din JWT_EXPIRES_IN; fără passwordHash și token în body', async () => {
    const res = await http().post(login).send({ email, password });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(res.body).not.toHaveProperty('token');

    const cookie = setCookie(res);
    expect(cookie).toContain('medconnect_auth_token=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain(`Max-Age=${Math.floor(getAuthTokenTtlMs() / 1000)}`);
  });

  it('401: același mesaj pentru email inexistent, parolă greșită și parolă scurtă', async () => {
    const attempts = [
      { email: `nimeni-${runId}@test.invalid`, password },
      { email, password: 'Gresita123' },
      { email, password: 'abc' },
    ];
    for (const body of attempts) {
      const res = await http().post(login).send(body);
      expect(res.status).toBe(401);
      expect(res.body.message).toBe(GENERIC);
      expect(setCookie(res)).not.toContain('medconnect_auth_token=');
    }
  });

  it.each([
    ['email invalid', { email: 'nu-este-email', password }],
    ['body gol', {}],
    ['parolă goală', { email, password: '' }],
  ])('400: %s', async (_name, body) => {
    const res = await http().post(login).send(body);
    expect(res.status).toBe(400);
  });

  it('200: login cu emailul scris cu majuscule și spații', async () => {
    const res = await http().post(login).send({ email: `  ${email.toUpperCase()} `, password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it('cookie-ul de la login funcționează la GET /auth/me', async () => {
    const res = await http().post(login).send({ email, password });
    const me = await http().get('/api/auth/me').set('Cookie', setCookie(res).split(';')[0]);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);
  });

  it('POST /auth/logout expiră cookie-ul cu aceleași opțiuni', async () => {
    const res = await http().post('/api/auth/logout');
    expect(res.status).toBe(200);
    const cookie = setCookie(res);
    expect(cookie).toContain('medconnect_auth_token=;');
    expect(cookie).toContain('Expires=Thu, 01 Jan 1970');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
  });
});
