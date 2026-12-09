import { randomUUID } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { UsersModule } from './users.module';

/**
 * GET/PUT /api/users/medical-record pe PostgreSQL real, prin HTTP.
 * Autentificarea e înlocuită (x-test-user = id utilizator); RolesGuard rămâne cel real.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

const prisma = new PrismaClient();

class FakeJwtAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const id = req.headers['x-test-user'];
    if (!id) throw new UnauthorizedException();
    const user = await prisma.user.findUnique({ where: { id } });
    req.user = { id, email: user?.email ?? '', role: user?.role ?? 'PATIENT' };
    return true;
  }
}

describeDb('/api/users/medical-record (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);
  const url = '/api/users/medical-record';
  let app: INestApplication;
  let patientId: string;
  let bareId: string;
  let doctorId: string;
  const http = () => request(app.getHttpServer());
  const mk = (label: string, role: Role) =>
    prisma.user.create({
      data: {
        email: `${label}-${runId}@test.invalid`,
        passwordHash: 'x',
        firstName: label,
        lastName: 'Test',
        role,
        gdprConsent: true,
      },
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [DatabaseModule, UsersModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    patientId = (await mk('pat', Role.PATIENT)).id;
    bareId = (await mk('bare', Role.PATIENT)).id; // fără rând de dosar
    doctorId = (await mk('doc', Role.DOCTOR)).id;
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    await prisma.$disconnect();
  });

  it('GET pe pacient fără rând: 200, liste goale, updatedAt null, fără scriere', async () => {
    const res = await http().get(url).set('x-test-user', bareId);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      patientId: bareId,
      patient: { firstName: 'bare', lastName: 'Test' },
      allergies: [],
      chronicConditions: [],
      currentMedications: [],
      updatedAt: null,
    });
    expect(await prisma.medicalRecord.count({ where: { patientId: bareId } })).toBe(0);
  });

  it('PUT apoi GET: datele normalizate se păstrează', async () => {
    const put = await http()
      .put(url)
      .set('x-test-user', patientId)
      .send({ allergies: [' Polen ', 'Polen'], chronicConditions: [], currentMedications: ['Noliprel'] });
    expect(put.status).toBe(200);
    expect(put.body.allergies).toEqual(['Polen']);
    expect(put.body.updatedAt).toEqual(expect.any(String));
    expect(put.body).not.toHaveProperty('id');

    const get = await http().get(url).set('x-test-user', patientId);
    expect(get.status).toBe(200);
    expect(get.body).toEqual(put.body);
    expect(await prisma.medicalRecord.count({ where: { patientId } })).toBe(1);
  });

  it('PUT invalid: 400', async () => {
    const res = await http().put(url).set('x-test-user', patientId).send({ allergies: [] });
    expect(res.status).toBe(400);
  });

  it('medicul primește 403 pe GET și PUT și nu își creează dosar', async () => {
    expect((await http().get(url).set('x-test-user', doctorId)).status).toBe(403);
    const put = await http()
      .put(url)
      .set('x-test-user', doctorId)
      .send({ allergies: [], chronicConditions: [], currentMedications: [] });
    expect(put.status).toBe(403);
    expect(await prisma.medicalRecord.count({ where: { patientId: doctorId } })).toBe(0);
  });

  it('fără sesiune: 401', async () => {
    expect((await http().get(url)).status).toBe(401);
  });
});
