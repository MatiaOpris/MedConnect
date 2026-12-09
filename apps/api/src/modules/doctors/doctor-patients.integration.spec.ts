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
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DoctorsModule } from './doctors.module';

/**
 * GET /api/doctors/patients/:patientId/medical-record pe PostgreSQL real, prin HTTP (#29).
 * Autentificarea e înlocuită (x-test-user = id utilizator, rolul vine din DB); RolesGuard și DoctorsModule rămân cele reale.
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

const POLICY_MESSAGE = 'Nu aveți acces la dosarul medical al acestui pacient.';

describeDb('/api/doctors/patients/:patientId/medical-record (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);
  let app: INestApplication;
  let specialtyId: string;
  const ids: Record<string, string> = {};
  const profileIds: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const get = (patientId: string, caller?: string) => {
    const req = http().get(`/api/doctors/patients/${patientId}/medical-record`);
    return caller ? req.set('x-test-user', caller) : req;
  };

  const mkUser = async (label: string, role: Role) => {
    const user = await prisma.user.create({
      data: {
        email: `${label.toLowerCase()}-${runId}@test.invalid`,
        passwordHash: 'x',
        firstName: label,
        lastName: 'Test',
        role,
        gdprConsent: true,
      },
    });
    ids[label] = user.id;
    return user;
  };
  const mkDoctor = async (label: string, withProfile = true) => {
    const user = await mkUser(label, Role.DOCTOR);
    if (withProfile) {
      const profile = await prisma.doctorProfile.create({
        data: { userId: user.id, clinicName: `Clinic ${runId}`, approvalStatus: 'APPROVED' },
      });
      profileIds[label] = profile.id;
    }
  };
  // Intervale disjuncte pentru același medic (constrângerea no_overlapping_appointments).
  // Baza e o dată fixă (10.01.2031), deci testul nu depinde de ziua în care rulează.
  const mkAppointment = (doctor: string, patient: string, status: AppointmentStatus, dayOffset: number) => {
    const start = new Date(Date.UTC(2031, 0, 10 + dayOffset, 9, 0, 0));
    return prisma.appointment.create({
      data: {
        patientId: ids[patient],
        doctorId: profileIds[doctor],
        specialtyId,
        type: ConsultationType.IN_PERSON,
        status,
        startTime: start,
        endTime: new Date(start.getTime() + 30 * 60_000),
        price: 100,
      },
    });
  };
  // message = POLICY_MESSAGE când refuzul trebuie să vină din politica de acces, nu din RolesGuard.
  const expectForbidden = (res: request.Response, message?: string) => {
    expect(res.status).toBe(403);
    expect(res.body.statusCode).toBe(403);
    expect(res.body.message).toEqual(message ?? expect.any(String));
    expect(res.body).not.toHaveProperty('allergies');
    expect(JSON.stringify(res.body)).not.toMatch(/Penicilină|Astm|Ventolin/);
  };
  const expectRecord = (res: request.Response) => {
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      patientId: ids.patient,
      patient: { firstName: 'patient', lastName: 'Test' },
      allergies: ['Penicilină'],
      chronicConditions: ['Astm'],
      currentMedications: ['Ventolin'],
      updatedAt: expect.any(String),
    });
    expect(res.body).not.toHaveProperty('id');
  };
  const recordCount = () => prisma.medicalRecord.count({ where: { patient: { email: { endsWith: `${runId}@test.invalid` } } } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [DatabaseModule, DoctorsModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    specialtyId = (await prisma.specialty.create({ data: { name: `Spec-${runId}` } })).id;

    await mkUser('patient', Role.PATIENT);
    await prisma.medicalRecord.create({
      data: {
        patientId: ids.patient,
        allergies: ['Penicilină'],
        chronicConditions: ['Astm'],
        currentMedications: ['Ventolin'],
      },
    });
    await mkUser('bare', Role.PATIENT); // fără rând de dosar
    await mkUser('otherPatient', Role.PATIENT);
    await prisma.medicalRecord.create({
      data: { patientId: ids.otherPatient, allergies: ['Latex'], chronicConditions: [], currentMedications: [] },
    });

    for (const d of ['docPending', 'docConfirmed', 'docCompleted', 'docRejected', 'docCancelled', 'docMixed', 'docOther', 'docRevoked']) {
      await mkDoctor(d);
    }
    await mkDoctor('docNoProfile', false);
    await mkUser('admin', Role.ADMIN);

    await mkAppointment('docPending', 'patient', AppointmentStatus.PENDING, 0);
    await mkAppointment('docPending', 'bare', AppointmentStatus.PENDING, 1);
    await mkAppointment('docConfirmed', 'patient', AppointmentStatus.CONFIRMED, 0);
    await mkAppointment('docCompleted', 'patient', AppointmentStatus.COMPLETED, -4000); // în trecut (2020)
    await mkAppointment('docRejected', 'patient', AppointmentStatus.REJECTED, 0);
    await mkAppointment('docCancelled', 'patient', AppointmentStatus.CANCELLED, 0);
    await mkAppointment('docMixed', 'patient', AppointmentStatus.CANCELLED, 0);
    await mkAppointment('docMixed', 'patient', AppointmentStatus.COMPLETED, 1);
    await mkAppointment('docOther', 'otherPatient', AppointmentStatus.CONFIRMED, 0);
    await mkAppointment('docRevoked', 'patient', AppointmentStatus.CONFIRMED, 0);
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    if (specialtyId) await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  it('1. fără sesiune: 401', async () => {
    expect((await get(ids.patient)).status).toBe(401);
  });

  it.each([
    ['2. programare PENDING', 'docPending'],
    ['3. programare CONFIRMED', 'docConfirmed'],
    ['4. programare COMPLETED', 'docCompleted'],
    ['5. CANCELLED și COMPLETED (ajunge una COMPLETED)', 'docMixed'],
  ])('%s: 200 cu dosarul pacientului, fără scriere', async (_label, doctor) => {
    const before = await recordCount();
    expectRecord(await get(ids.patient, ids[doctor]));
    expect(await recordCount()).toBe(before);
  });

  it('6. doar REJECTED: 403 cu mesajul politicii', async () => {
    expectForbidden(await get(ids.patient, ids.docRejected), POLICY_MESSAGE);
  });

  it('7. doar CANCELLED: 403', async () => {
    expectForbidden(await get(ids.patient, ids.docCancelled), POLICY_MESSAGE);
  });

  it('8. alt medic (fără programare cu pacientul): 403', async () => {
    expectForbidden(await get(ids.patient, ids.docOther), POLICY_MESSAGE);
  });

  it('9. același medic, propriul pacient: 200 (control pozitiv pentru 8)', async () => {
    const res = await get(ids.otherPatient, ids.docOther);
    expect(res.status).toBe(200);
    expect(res.body.patientId).toBe(ids.otherPatient);
    expect(res.body.allergies).toEqual(['Latex']);
    expect(res.body).not.toHaveProperty('id');
  });

  it('10. medic fără profil: 403', async () => {
    expectForbidden(await get(ids.patient, ids.docNoProfile), POLICY_MESSAGE);
  });

  it('11. UUID inexistent: 403, nu 404', async () => {
    expectForbidden(await get(randomUUID(), ids.docConfirmed), POLICY_MESSAGE);
  });

  it('12. patientId care nu e UUID: 403, nu 500', async () => {
    expectForbidden(await get('not-a-uuid', ids.docConfirmed), POLICY_MESSAGE);
  });

  it('13. pacientul pe ruta medicului, cu propriul id: 403', async () => {
    expectForbidden(await get(ids.patient, ids.patient));
  });

  it('14. admin: 403', async () => {
    expectForbidden(await get(ids.patient, ids.admin));
  });

  it('15. pacient fără dosar: 200, liste goale, updatedAt null, fără scriere', async () => {
    const before = await recordCount();
    const res = await get(ids.bare, ids.docPending);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      patientId: ids.bare,
      patient: { firstName: 'bare', lastName: 'Test' },
      allergies: [],
      chronicConditions: [],
      currentMedications: [],
      updatedAt: null,
    });
    expect(await prisma.medicalRecord.count({ where: { patientId: ids.bare } })).toBe(0);
    expect(await recordCount()).toBe(before);
  });

  it('16. accesul se pierde când programarea e anulată: 200, apoi 403', async () => {
    expectRecord(await get(ids.patient, ids.docRevoked));
    await prisma.appointment.updateMany({
      where: { doctorId: profileIds.docRevoked, patientId: ids.patient },
      data: { status: AppointmentStatus.CANCELLED },
    });
    expectForbidden(await get(ids.patient, ids.docRevoked), POLICY_MESSAGE);
  });
});
