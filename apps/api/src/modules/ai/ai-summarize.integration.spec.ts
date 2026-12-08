import { randomUUID } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, ConsultationType, PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AppointmentsModule } from '../appointments/appointments.module';
import { DailyVideoProvider } from '../video/providers/daily-video.provider';
import { AiModule } from './ai.module';

/**
 * POST /api/ai/summarize pe PostgreSQL real, prin HTTP (#180).
 * Autentificarea e înlocuită (x-test-user = id utilizator, rolul vine din DB); RolesGuard și modulele rămân cele reale.
 * Generatorul e șablonul determinist, fără rețea. Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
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

describeDb('/api/ai/summarize (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);
  let app: INestApplication;
  let specialtyId: string;
  const ids: Record<string, string> = {};
  const profileIds: Record<string, string> = {};
  const appts: Record<string, string> = {};
  const http = () => request(app.getHttpServer());
  const summarize = (body: unknown, caller?: string) => {
    const req = http().post('/api/ai/summarize').send(body as object);
    return caller ? req.set('x-test-user', caller) : req;
  };
  const getNote = (appointmentId: string, caller: string) =>
    http().get(`/api/appointments/${appointmentId}/notes`).set('x-test-user', caller);
  const dbSummary = async (appointmentId: string) =>
    (await prisma.consultationNote.findUnique({ where: { appointmentId } }))?.aiSummary ?? null;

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
  const mkDoctor = async (label: string) => {
    const user = await mkUser(label, Role.DOCTOR);
    profileIds[label] = (
      await prisma.doctorProfile.create({
        data: { userId: user.id, clinicName: `Clinic ${runId}`, approvalStatus: 'APPROVED' },
      })
    ).id;
  };
  // Intervale disjuncte pentru același medic; bază fixă (2031 viitor, 2020 trecut), independentă de ziua rulării.
  const mkAppointment = async (label: string, doctor: string, patient: string, status: AppointmentStatus, day: number, past = true) => {
    const start = past ? new Date(Date.UTC(2020, 0, 10 + day, 9, 0, 0)) : new Date(Date.UTC(2031, 0, 10 + day, 9, 0, 0));
    const appt = await prisma.appointment.create({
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
    appts[label] = appt.id;
    return appt;
  };
  const mkNote = (label: string, aiSummary: string | null = null) =>
    prisma.consultationNote.create({
      data: {
        appointmentId: appts[label],
        diagnosis: 'Gripă',
        clinicalNotes: 'NOTA-PRIVATA',
        recommendations: 'Odihnă și lichide',
        aiSummary,
      },
    });
  const noteCount = () => prisma.consultationNote.count({ where: { appointment: { patient: { email: { endsWith: `${runId}@test.invalid` } } } } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), DatabaseModule, AiModule, AppointmentsModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      // Videoconsultația nu e folosită aici; fără stub, DailyVideoProvider cere chei de mediu
      .overrideProvider(DailyVideoProvider)
      .useValue({})
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    specialtyId = (await prisma.specialty.create({ data: { name: `Spec-${runId}` } })).id;
    await mkUser('patient', Role.PATIENT);
    await mkUser('otherPatient', Role.PATIENT);
    await mkUser('admin', Role.ADMIN);
    await mkDoctor('doc');
    await mkDoctor('otherDoc');

    await mkAppointment('generate', 'doc', 'patient', AppointmentStatus.COMPLETED, 0);
    await mkNote('generate');
    await mkAppointment('edited', 'doc', 'patient', AppointmentStatus.COMPLETED, 1);
    await mkNote('edited', 'Rezumat editat de medic');
    await mkAppointment('noNote', 'doc', 'patient', AppointmentStatus.COMPLETED, 2);
    await mkAppointment('pending', 'doc', 'patient', AppointmentStatus.PENDING, 3);
    await mkAppointment('cancelled', 'doc', 'patient', AppointmentStatus.CANCELLED, 4);
    await mkAppointment('rejected', 'doc', 'patient', AppointmentStatus.REJECTED, 5);
    await mkAppointment('future', 'doc', 'patient', AppointmentStatus.CONFIRMED, 6, false);
    await mkAppointment('patientGen', 'doc', 'patient', AppointmentStatus.COMPLETED, 7);
    await mkNote('patientGen');
  });

  afterAll(async () => {
    await app?.close();
    // Programările (și notițele lor) se șterg odată cu utilizatorii, prin cascadă; profilele medicilor idem.
    await prisma.consultationNote.deleteMany({ where: { appointmentId: { in: Object.values(appts) } } });
    await prisma.appointment.deleteMany({ where: { id: { in: Object.values(appts) } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    if (specialtyId) await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  it('fără sesiune: 401', async () => {
    expect((await summarize({ appointmentId: appts.generate })).status).toBe(401);
  });

  it('adminul, alt medic și alt pacient: 403, fără scriere', async () => {
    for (const caller of ['admin', 'otherDoc', 'otherPatient']) {
      const res = await summarize({ appointmentId: appts.generate }, ids[caller]);
      expect(res.status).toBe(403);
    }
    const draft = await summarize(
      { appointmentId: appts.generate, diagnosis: 'Gripă', recommendations: 'Odihnă și lichide' },
      ids.otherDoc,
    );
    expect(draft.status).toBe(403);
    expect(await dbSummary(appts.generate)).toBeNull();
  });

  it('programare inexistentă: 404 (înaintea oricărui 403)', async () => {
    expect((await summarize({ appointmentId: randomUUID() }, ids.otherPatient)).status).toBe(404);
    expect((await summarize({ appointmentId: randomUUID() }, ids.doc)).status).toBe(404);
  });

  it('body invalid: 400', async () => {
    expect((await summarize({}, ids.doc)).status).toBe(400);
    expect((await summarize({ appointmentId: 'abc' }, ids.doc)).status).toBe(400);
    expect((await summarize({ appointmentId: appts.generate, extra: 1 }, ids.doc)).status).toBe(400);
    expect((await summarize({ appointmentId: appts.generate, diagnosis: 'Gripă' }, ids.doc)).status).toBe(400);
  });

  it('fără notiță: 404 pentru medic și pacient', async () => {
    expect((await summarize({ appointmentId: appts.noNote }, ids.doc)).status).toBe(404);
    expect((await summarize({ appointmentId: appts.noNote }, ids.patient)).status).toBe(404);
  });

  it('medicul generează din notița salvată: 200, salvat în DB, vizibil pacientului în GET notes, fără clinicalNotes', async () => {
    const res = await summarize({ appointmentId: appts.generate }, ids.doc);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      appointmentId: appts.generate,
      summary: expect.stringContaining('Gripă'),
      disclaimer: expect.any(String),
      persisted: true,
    });
    expect(JSON.stringify(res.body)).not.toContain('NOTA-PRIVATA');
    expect(await dbSummary(appts.generate)).toBe(res.body.summary);

    const patientView = await getNote(appts.generate, ids.patient);
    expect(patientView.status).toBe(200);
    expect(patientView.body.aiSummary).toBe(res.body.summary);
    expect(patientView.body).not.toHaveProperty('clinicalNotes');
    expect((await getNote(appts.generate, ids.doc)).body.aiSummary).toBe(res.body.summary);
  });

  it('medicul regenerează și suprascrie un rezumat editat', async () => {
    const res = await summarize({ appointmentId: appts.edited }, ids.doc);
    expect(res.status).toBe(200);
    expect(res.body.summary).not.toBe('Rezumat editat de medic');
    expect(await dbSummary(appts.edited)).toBe(res.body.summary);
  });

  it('pacientul generează când rezumatul lipsește, apoi primește același rezumat neschimbat', async () => {
    const first = await summarize({ appointmentId: appts.patientGen }, ids.patient);
    expect(first.status).toBe(200);
    expect(first.body.persisted).toBe(true);
    expect(await dbSummary(appts.patientGen)).toBe(first.body.summary);

    await prisma.consultationNote.update({ where: { appointmentId: appts.patientGen }, data: { aiSummary: 'Editat între timp' } });
    const second = await summarize({ appointmentId: appts.patientGen }, ids.patient);
    expect(second.body.summary).toBe('Editat între timp');
    expect(await dbSummary(appts.patientGen)).toBe('Editat între timp');
  });

  it('pacientul nu poate trimite draft: 403', async () => {
    const res = await summarize(
      { appointmentId: appts.generate, diagnosis: 'Gripă', recommendations: 'Odihnă și lichide' },
      ids.patient,
    );
    expect(res.status).toBe(403);
  });

  it('previzualizare draft de medic: 200, persisted false, fără scriere, chiar fără notiță', async () => {
    const before = await noteCount();
    const res = await summarize(
      { appointmentId: appts.noNote, diagnosis: 'Răceală', recommendations: 'Ceai cald și repaus' },
      ids.doc,
    );
    expect(res.status).toBe(200);
    expect(res.body.persisted).toBe(false);
    expect(res.body.summary).toContain('Răceală');
    expect(await noteCount()).toBe(before);

    const onExisting = await summarize(
      { appointmentId: appts.edited, diagnosis: 'Răceală', recommendations: 'Ceai cald și repaus' },
      ids.doc,
    );
    expect(onExisting.body.persisted).toBe(false);
    expect(await dbSummary(appts.edited)).not.toContain('Răceală');
  });

  it.each([
    ['pending', 409],
    ['cancelled', 409],
    ['rejected', 409],
    ['future', 400],
  ])('previzualizare pe programarea %s: %i', async (label, status) => {
    const res = await summarize(
      { appointmentId: appts[label], diagnosis: 'Răceală', recommendations: 'Ceai cald și repaus' },
      ids.doc,
    );
    expect(res.status).toBe(status);
  });
});
