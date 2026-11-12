import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { AuthModule } from './auth.module';
import { AuthService } from './auth.service';
import { getLoginRateLimit } from './auth.throttle';

describe('getLoginRateLimit', () => {
  const env = process.env.LOGIN_RATE_LIMIT;
  afterEach(() => {
    if (env === undefined) delete process.env.LOGIN_RATE_LIMIT;
    else process.env.LOGIN_RATE_LIMIT = env;
  });

  it('implicit 10', () => {
    delete process.env.LOGIN_RATE_LIMIT;
    expect(getLoginRateLimit()).toBe(10);
  });

  it('citește LOGIN_RATE_LIMIT', () => {
    process.env.LOGIN_RATE_LIMIT = '25';
    expect(getLoginRateLimit()).toBe(25);
  });

  it.each(['0', '-3', '2.5', 'abc'])('LOGIN_RATE_LIMIT=%p invalid → eroare', (value) => {
    process.env.LOGIN_RATE_LIMIT = value;
    expect(() => getLoginRateLimit()).toThrow('LOGIN_RATE_LIMIT invalid');
  });
});

/** Rate limiting pe POST /api/auth/login, prin HTTP, fără bază de date (AuthService mock). */
describe('POST /api/auth/login — rate limiting', () => {
  const LIMIT = 3;
  const authService = { login: jest.fn() };
  let app: INestApplication;
  const env = process.env.LOGIN_RATE_LIMIT;

  beforeAll(async () => {
    process.env.LOGIN_RATE_LIMIT = String(LIMIT);
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(AuthService)
      .useValue(authService)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    if (env === undefined) delete process.env.LOGIN_RATE_LIMIT;
    else process.env.LOGIN_RATE_LIMIT = env;
  });

  it(`după ${LIMIT} încercări pe minut întoarce 429 fără să mai verifice parola`, async () => {
    authService.login.mockRejectedValue(new UnauthorizedException('Email sau parolă incorectă.'));
    const body = { email: 'ion@x.com', password: 'Gresita1' };

    for (let i = 0; i < LIMIT; i++) {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send(body);
      expect(res.status).toBe(401);
    }

    const blocked = await request(app.getHttpServer()).post('/api/auth/login').send(body);
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe(
      'Prea multe încercări de autentificare. Încearcă din nou peste un minut.',
    );
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(authService.login).toHaveBeenCalledTimes(LIMIT);
  });

  it('logout nu e limitat', async () => {
    for (let i = 0; i < LIMIT + 2; i++) {
      const res = await request(app.getHttpServer()).post('/api/auth/logout');
      expect(res.status).toBe(200);
    }
  });
});
