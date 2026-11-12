import { randomUUID } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, ConsultationType, PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ConsultationTypesController } from './consultation-types.controller';
import { ConsultationTypesService } from './consultation-types.service';

/**
 * CRUD tipuri de consultație pe PostgreSQL real, prin HTTP.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1 (vezi appointments.constraints.spec.ts).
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

describeDb('/api/doctors/me/consultation-types (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];
  let app: INestApplication;
  let specialtyId: string;
  let patientId: string;
  let doctorUserId: string;
  let doctorProfileId: string;
  let otherDoctorUserId: string;
  let otherDoctorTypeId: string;

  const makeDoctor = async (label: string) => {
    const user = await prisma.user.create({
      data: {
        email: `db-test-${runId}-${label}@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: 'Dr',
        lastName: label,
        role: Role.DOCTOR,
        doctorProfile: { create: { clinicName: 'Clinica de test' } },
      },
      include: { doctorProfile: true },
    });
    createdUserIds.push(user.id);
    return { userId: user.id, profileId: user.doctorProfile!.id };
  };

  const asDoctor = (req: request.Test) =>
    req.set('x-test-user-id', doctorUserId).set('x-test-role', Role.DOCTOR);
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const specialty = await prisma.specialty.create({ data: { name: `ct-${runId}` } });
    specialtyId = specialty.id;

    const patient = await prisma.user.create({
      data: {
        email: `db-test-${runId}-patient@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: 'Pacient',
        lastName: 'Test',
        role: Role.PATIENT,
      },
    });
    createdUserIds.push(patient.id);
    patientId = patient.id;

    const doctor = await makeDoctor('principal');
    doctorUserId = doctor.userId;
    doctorProfileId = doctor.profileId;

    const other = await makeDoctor('altul');
    otherDoctorUserId = other.userId;
    const otherType = await prisma.doctorConsultationType.create({
      data: { doctorId: other.profileId, type: ConsultationType.ONLINE, durationMinutes: 20, price: 100 },
    });
    otherDoctorTypeId = otherType.id;

    const moduleRef = await Test.createTestingModule({
      controllers: [ConsultationTypesController],
      providers: [ConsultationTypesService, { provide: PrismaService, useValue: prisma }],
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
    await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  const url = '/api/doctors/me/consultation-types';

  describe('acces', () => {
    it('pacientul primește 403', async () => {
      const res = await http()
        .get(url)
        .set('x-test-user-id', patientId)
        .set('x-test-role', Role.PATIENT);

      expect(res.status).toBe(403);
    });

    it('fără autentificare primește 401', async () => {
      expect((await http().get(url)).status).toBe(401);
    });
  });

  describe('validarea duratei și a prețului', () => {
    it.each([
      ['durată 0', { durationMinutes: 0 }],
      ['durată sub minim (4)', { durationMinutes: 4 }],
      ['durată peste maxim (241)', { durationMinutes: 241 }],
      ['durată cu zecimale', { durationMinutes: 30.5 }],
      ['durată text', { durationMinutes: '30' }],
      ['preț negativ', { price: -1 }],
      ['tip necunoscut', { type: 'DOMICILIU' }],
    ])('respinge cu 400: %s', async (_label, override) => {
      const body = { type: 'ONLINE', durationMinutes: 30, price: 100, ...override };

      const res = await asDoctor(http().post(url)).send(body);

      expect(res.status).toBe(400);
      expect(Array.isArray(res.body.message)).toBe(true);
    });

    it('respinge cu 400 un corp fără câmpuri obligatorii', async () => {
      const res = await asDoctor(http().post(url)).send({});

      expect(res.status).toBe(400);
    });
  });

  describe('CRUD', () => {
    let createdId: string;

    it('creează un tip valid', async () => {
      const res = await asDoctor(http().post(url)).send({
        type: 'IN_PERSON',
        durationMinutes: 45,
        price: 300,
      });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ type: 'IN_PERSON', durationMinutes: 45, doctorId: doctorProfileId });
      createdId = res.body.id;
    });

    it('refuză un al doilea tip identic cu 409', async () => {
      const res = await asDoctor(http().post(url)).send({
        type: 'IN_PERSON',
        durationMinutes: 30,
        price: 100,
      });

      expect(res.status).toBe(409);
    });

    it('listează doar tipurile proprii', async () => {
      const res = await asDoctor(http().get(url));

      expect(res.status).toBe(200);
      expect(res.body.map((t: { id: string }) => t.id)).toEqual([createdId]);
    });

    it('modifică durata', async () => {
      const res = await asDoctor(http().put(`${url}/${createdId}`)).send({ durationMinutes: 60 });

      expect(res.status).toBe(200);
      expect(res.body.durationMinutes).toBe(60);
      expect(Number(res.body.price)).toBe(300);
    });

    it('respinge cu 400 o modificare fără câmpuri sau cu durată invalidă', async () => {
      expect((await asDoctor(http().put(`${url}/${createdId}`)).send({})).status).toBe(400);
      expect(
        (await asDoctor(http().put(`${url}/${createdId}`)).send({ durationMinutes: 1 })).status,
      ).toBe(400);
    });

    it('nu permite modificarea sau ștergerea tipului altui medic (404)', async () => {
      const put = await asDoctor(http().put(`${url}/${otherDoctorTypeId}`)).send({ price: 1 });
      const del = await asDoctor(http().delete(`${url}/${otherDoctorTypeId}`));

      expect(put.status).toBe(404);
      expect(del.status).toBe(404);
      const untouched = await prisma.doctorConsultationType.findUnique({
        where: { id: otherDoctorTypeId },
      });
      expect(untouched).toMatchObject({ durationMinutes: 20 });
      expect(otherDoctorUserId).toBeDefined();
    });

    it('refuză ștergerea cu 409 când există o programare viitoare activă', async () => {
      const future = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const appointment = await prisma.appointment.create({
        data: {
          patientId,
          doctorId: doctorProfileId,
          specialtyId,
          type: ConsultationType.IN_PERSON,
          startTime: future,
          endTime: new Date(future.getTime() + 45 * 60 * 1000),
          price: 300,
          status: AppointmentStatus.CONFIRMED,
        },
      });

      const res = await asDoctor(http().delete(`${url}/${createdId}`));

      expect(res.status).toBe(409);
      expect(await prisma.doctorConsultationType.count({ where: { id: createdId } })).toBe(1);

      // După anularea programării, ștergerea devine posibilă
      await prisma.appointment.update({
        where: { id: appointment.id },
        data: { status: AppointmentStatus.CANCELLED },
      });
    });

    it('șterge tipul când nu mai are programări viitoare active', async () => {
      const res = await asDoctor(http().delete(`${url}/${createdId}`));

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ deleted: true });
      expect(await prisma.doctorConsultationType.count({ where: { id: createdId } })).toBe(0);
    });

    it('ștergerea unui tip inexistent returnează 404', async () => {
      const res = await asDoctor(http().delete(`${url}/${createdId}`));

      expect(res.status).toBe(404);
    });
  });
});
