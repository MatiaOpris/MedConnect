import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { AuthModule } from './auth.module';

/**
 * POST /api/auth/register/patient pe PostgreSQL real, prin HTTP.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('POST /api/auth/register/patient (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const email = `reg-${runId}@test.invalid`;
  const url = '/api/auth/register/patient';
  const password = 'Parola123';
  const body = {
    email,
    password,
    firstName: 'Ion',
    lastName: 'Popescu',
    gdprConsent: true,
  };
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      // AuthModule primește PrismaService din DatabaseModule (global), ca în AppModule.
      imports: [DatabaseModule, AuthModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid`, mode: 'insensitive' } } });
    await prisma.$disconnect();
  });

  it('201: creează pacientul, fișa medicală, setează cookie-ul și nu expune passwordHash', async () => {
    const res = await http().post(url).send(body);

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(email);
    expect(res.body.user.role).toBe(Role.PATIENT);
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');

    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookie).toContain('medconnect_auth_token=');
    expect(cookie).toContain('HttpOnly');

    const db = await prisma.user.findUnique({ where: { email }, include: { medicalRecord: true } });
    expect(db?.role).toBe(Role.PATIENT);
    expect(db?.medicalRecord).not.toBeNull();
    expect(db?.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(db?.passwordHash).not.toBe(password);
  });

  it('409: email duplicat', async () => {
    const res = await http().post(url).send(body);
    expect(res.status).toBe(409);
    expect(res.body.message).toContain('deja înregistrată');
  });

  it('409: email duplicat cu majuscule și spații', async () => {
    const res = await http().post(url).send({ ...body, email: `  ${email.toUpperCase()} ` });
    expect(res.status).toBe(409);
  });

  it('cereri concurente cu același email nou: un singur cont, restul 409 cu mesajul de email', async () => {
    const concurrent = `conc-${runId}@test.invalid`;
    const results = await Promise.all(
      [1, 2, 3].map(() => http().post(url).send({ ...body, email: concurrent })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);
    for (const r of results.filter((x) => x.status === 409)) {
      expect(r.body.message).toBe('O adresă de email identică este deja înregistrată.');
    }
    expect(await prisma.user.count({ where: { email: concurrent } })).toBe(1);
  });

  it('200: login cu emailul scris cu majuscule și spații', async () => {
    const res = await http()
      .post('/api/auth/login')
      .send({ email: `  ${email.toUpperCase()} `, password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it('baza de date respinge un email nenormalizat scris direct', async () => {
    await expect(
      prisma.user.create({
        data: {
          email: `Raw-${runId}@test.invalid`,
          passwordHash: 'not-a-real-hash',
          firstName: 'X',
          lastName: 'Y',
        },
      }),
    ).rejects.toThrow(/users_email_normalized_check/);
  });

  it.each([
    ['parolă slabă', { password: 'slaba' }],
    ['gdprConsent false', { gdprConsent: false }],
    ['email invalid', { email: 'nu-e-email' }],
  ])('400: %s', async (_label, override) => {
    const res = await http().post(url).send({ ...body, email: `x-${runId}@test.invalid`, ...override });
    expect(res.status).toBe(400);
  });
});
