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
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { WeeklyScheduleController } from './weekly-schedule.controller';
import { WeeklyScheduleService } from './weekly-schedule.service';

/**
 * Program săptămânal pe PostgreSQL real, prin HTTP.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 * Autentificarea JWT este înlocuită cu headerele x-test-user-id / x-test-role; RolesGuard este cel real.
 */
class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const id = req.headers['x-test-user-id'];
    const role = req.headers['x-test-role'];
    if (!id || !role) throw new UnauthorizedException();
    req.user = { id, role };
    return true;
  }
}

const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('/api/doctors/me/weekly-schedule (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];
  let app: INestApplication;
  let patientId: string;
  let doctorUserId: string;
  let doctorProfileId: string;
  let noProfileDoctorId: string;
  let otherDoctorUserId: string;
  let otherDoctorProfileId: string;

  const makeUser = async (label: string, role: Role, withProfile: boolean) => {
    const user = await prisma.user.create({
      data: {
        email: `db-test-${runId}-${label}@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: 'Test',
        lastName: label,
        role,
        ...(withProfile ? { doctorProfile: { create: { clinicName: 'Clinica de test' } } } : {}),
      },
      include: { doctorProfile: true },
    });
    createdUserIds.push(user.id);
    return { userId: user.id, profileId: user.doctorProfile?.id };
  };

  const as = (req: request.Test, userId: string, role: Role) =>
    req.set('x-test-user-id', userId).set('x-test-role', role);
  const asDoctor = (req: request.Test) => as(req, doctorUserId, Role.DOCTOR);
  const http = () => request(app.getHttpServer());
  const url = '/api/doctors/me/weekly-schedule';
  type SlotRow = { dayOfWeek: string; startTime: string; endTime: string };
  const summary = (r: SlotRow[]) => r.map((s) => `${s.dayOfWeek} ${s.startTime}-${s.endTime}`);
  /** Pune direct în DB programul medicului principal, ca fiecare test să pornească dintr-o stare cunoscută. */
  const seedSchedule = async (rows: Array<SlotRow & { isBreak?: boolean }>) => {
    await prisma.weeklySchedule.deleteMany({ where: { doctorId: doctorProfileId } });
    await prisma.weeklySchedule.createMany({
      data: rows.map((r) => ({ doctorId: doctorProfileId, ...r }) as never),
    });
  };

  beforeAll(async () => {
    patientId = (await makeUser('patient', Role.PATIENT, false)).userId;
    noProfileDoctorId = (await makeUser('fara-profil', Role.DOCTOR, false)).userId;
    const doctor = await makeUser('principal', Role.DOCTOR, true);
    doctorUserId = doctor.userId;
    doctorProfileId = doctor.profileId!;
    const other = await makeUser('altul', Role.DOCTOR, true);
    otherDoctorUserId = other.userId;
    otherDoctorProfileId = other.profileId!;
    await prisma.weeklySchedule.create({
      data: { doctorId: otherDoctorProfileId, dayOfWeek: 'FRIDAY', startTime: '10:00', endTime: '11:00' },
    });

    const moduleRef = await Test.createTestingModule({
      controllers: [WeeklyScheduleController],
      providers: [WeeklyScheduleService, { provide: PrismaService, useValue: prisma }],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  describe('acces', () => {
    it('fără autentificare primește 401', async () => {
      expect((await http().get(url)).status).toBe(401);
      expect((await http().put(url).send({ slots: [] })).status).toBe(401);
    });

    it('pacientul primește 403', async () => {
      expect((await as(http().get(url), patientId, Role.PATIENT)).status).toBe(403);
      expect((await as(http().put(url), patientId, Role.PATIENT).send({ slots: [] })).status).toBe(403);
    });

    it('doctorul fără profil primește 404', async () => {
      expect((await as(http().get(url), noProfileDoctorId, Role.DOCTOR)).status).toBe(404);
      expect(
        (await as(http().put(url), noProfileDoctorId, Role.DOCTOR).send({ slots: [] })).status,
      ).toBe(404);
    });
  });

  describe('PUT + GET', () => {
    it('programul inițial este gol', async () => {
      await seedSchedule([]);
      const res = await asDoctor(http().get(url));

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('salvează mai multe intervale pe zi și le returnează sortate', async () => {
      await seedSchedule([]);
      const res = await asDoctor(http().put(url)).send({
        slots: [
          { dayOfWeek: 'WEDNESDAY', startTime: '09:00', endTime: '13:00' },
          { dayOfWeek: 'MONDAY', startTime: '14:00', endTime: '16:00' },
          { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' },
          { dayOfWeek: 'MONDAY', startTime: '12:00', endTime: '14:00' },
        ],
      });

      expect(res.status).toBe(200);
      const expected = [
        'MONDAY 08:00-12:00',
        'MONDAY 12:00-14:00',
        'MONDAY 14:00-16:00',
        'WEDNESDAY 09:00-13:00',
      ];
      expect(summary(res.body)).toEqual(expected);
      expect(summary((await asDoctor(http().get(url))).body)).toEqual(expected);
    });

    it('înlocuiește integral programul anterior', async () => {
      await seedSchedule([
        { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: 'TUESDAY', startTime: '08:00', endTime: '12:00' },
      ]);
      const res = await asDoctor(http().put(url)).send({
        slots: [{ dayOfWeek: 'FRIDAY', startTime: '10:05', endTime: '11:55' }],
      });

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(await prisma.weeklySchedule.count({ where: { doctorId: doctorProfileId } })).toBe(1);
    });

    it('nu atinge programul altui medic', async () => {
      await asDoctor(http().put(url)).send({
        slots: [{ dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' }],
      });
      expect(await prisma.weeklySchedule.count({ where: { doctorId: otherDoctorProfileId } })).toBe(1);
      const res = await as(http().get(url), otherDoctorUserId, Role.DOCTOR);
      expect(res.body.map((s: { dayOfWeek: string }) => s.dayOfWeek)).toEqual(['FRIDAY']);
    });

    it('input invalid → 400 și programul existent rămâne neschimbat', async () => {
      await seedSchedule([{ dayOfWeek: 'FRIDAY', startTime: '10:00', endTime: '11:00' }]);
      const before = await prisma.weeklySchedule.findMany({ where: { doctorId: doctorProfileId } });

      const res = await asDoctor(http().put(url)).send({
        slots: [
          { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' },
          { dayOfWeek: 'MONDAY', startTime: '11:00', endTime: '15:00' },
        ],
      });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('slots.1: Intervalele din aceeași zi nu se pot suprapune');
      const after = await prisma.weeklySchedule.findMany({ where: { doctorId: doctorProfileId } });
      expect(after.map((s) => s.id).sort()).toEqual(before.map((s) => s.id).sort());
    });

    it.each([
      ['final egal cu începutul', { startTime: '09:00', endTime: '09:00' }],
      ['final înainte de început', { startTime: '18:00', endTime: '08:00' }],
      ['minute care nu sunt multiplu de 5', { startTime: '09:07', endTime: '10:00' }],
      ['format invalid', { startTime: '9:00', endTime: '10:00' }],
      ['isBreak: true', { startTime: '12:00', endTime: '13:00', isBreak: true }],
    ])('respinge cu 400: %s', async (_label, override) => {
      const res = await asDoctor(http().put(url)).send({
        slots: [{ dayOfWeek: 'MONDAY', ...override }],
      });

      expect(res.status).toBe(400);
      expect(Array.isArray(res.body.message)).toBe(true);
    });

    it('respinge cu 400 un corp fără slots', async () => {
      expect((await asDoctor(http().put(url)).send({})).status).toBe(400);
    });

    it('program gol golește agenda', async () => {
      await seedSchedule([{ dayOfWeek: 'FRIDAY', startTime: '10:00', endTime: '11:00' }]);
      const res = await asDoctor(http().put(url)).send({ slots: [] });

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
      expect(await prisma.weeklySchedule.count({ where: { doctorId: doctorProfileId } })).toBe(0);
    });

    it('GET ascunde pauzele vechi (isBreak = true), iar ciclul GET → PUT rămâne valid', async () => {
      await seedSchedule([
        { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '16:00' },
        { dayOfWeek: 'MONDAY', startTime: '12:00', endTime: '13:00', isBreak: true },
      ]);

      const got = await asDoctor(http().get(url));
      expect(got.status).toBe(200);
      expect(summary(got.body)).toEqual(['MONDAY 08:00-16:00']);

      const put = await asDoctor(http().put(url)).send({ slots: got.body });
      expect(put.status).toBe(200);
      expect(summary(put.body)).toEqual(['MONDAY 08:00-16:00']);
      // PUT înlocuiește tot, deci pauza veche dispare și din DB.
      expect(
        await prisma.weeklySchedule.count({ where: { doctorId: doctorProfileId, isBreak: true } }),
      ).toBe(0);
    });

    it('PUT-uri concurente nu amestecă programele (rezultatul este exact unul dintre ele)', async () => {
      await seedSchedule([]);
      const a = { slots: [{ dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' }] };
      const b = { slots: [{ dayOfWeek: 'MONDAY', startTime: '10:00', endTime: '14:00' }] };

      for (let round = 0; round < 5; round++) {
        const results = await Promise.all([
          asDoctor(http().put(url)).send(a),
          asDoctor(http().put(url)).send(b),
          asDoctor(http().put(url)).send(a),
          asDoctor(http().put(url)).send(b),
        ]);
        expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);

        const rows = await prisma.weeklySchedule.findMany({ where: { doctorId: doctorProfileId } });
        expect([['MONDAY 08:00-12:00'], ['MONDAY 10:00-14:00']]).toContainEqual(summary(rows));
      }
    });
  });

  describe('constrângeri în baza de date', () => {
    it('CHECK respinge end_time <= start_time chiar ocolind API-ul', async () => {
      await expect(
        prisma.weeklySchedule.create({
          data: { doctorId: doctorProfileId, dayOfWeek: 'MONDAY', startTime: '12:00', endTime: '12:00' },
        }),
      ).rejects.toThrow();
    });
  });
});
