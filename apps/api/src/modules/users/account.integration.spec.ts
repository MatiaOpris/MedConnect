import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, ConsultationType, PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/auth.password';
import { UsersModule } from './users.module';
import { ACCOUNT_DELETION_CANCELLATION_REASON, anonymizedEmail } from './account.service';

/**
 * GET /api/users/me/export și DELETE /api/users/me pe PostgreSQL real, prin HTTP,
 * plus backfill-ul migrației pentru data consimțământului.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

const DAY = 24 * 60 * 60 * 1000;

describeDb('Cont GDPR: export și ștergere (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const email = `gdpr-${runId}@test.invalid`;
  const password = 'Parola123';
  let app: INestApplication;
  let cookie: string;
  let patientId: string;
  let doctorUserId: string;
  let doctorEmail: string;
  let specialtyId: string;
  let pastId: string;
  let futureId: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule, AuthModule, UsersModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    const reg = await http().post('/api/auth/register/patient').send({
      email,
      password,
      firstName: 'Ion',
      lastName: 'Popescu',
      phoneNumber: '+40721000999',
      gdprConsent: true,
    });
    expect(reg.status).toBe(201);
    patientId = reg.body.user.id;
    cookie = (reg.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');

    const specialty = await prisma.specialty.create({ data: { name: `Specialitate GDPR ${runId}` } });
    specialtyId = specialty.id;
    doctorEmail = `gdpr-doc-${runId}@test.invalid`;
    const doctor = await prisma.user.create({
      data: {
        email: doctorEmail,
        passwordHash: await hashPassword(password),
        firstName: 'Ana',
        lastName: 'Medic',
        role: Role.DOCTOR,
        gdprConsent: true,
        doctorProfile: {
          create: { clinicName: 'Clinica GDPR', specialties: { create: [{ specialtyId }] } },
        },
      },
      include: { doctorProfile: true },
    });
    doctorUserId = doctor.id;
    const doctorId = doctor.doctorProfile!.id;

    const now = Date.now();
    const base = { patientId, doctorId, specialtyId, type: ConsultationType.ONLINE, price: 120 };
    const past = await prisma.appointment.create({
      data: {
        ...base,
        status: AppointmentStatus.COMPLETED,
        startTime: new Date(now - 10 * DAY),
        endTime: new Date(now - 10 * DAY + 20 * 60 * 1000),
        consultationNote: {
          create: {
            diagnosis: 'Hipertensiune',
            clinicalNotes: 'NOTA-INTERNA-SECRETA',
            recommendations: 'Mișcare zilnică',
          },
        },
      },
    });
    pastId = past.id;
    const future = await prisma.appointment.create({
      data: {
        ...base,
        status: AppointmentStatus.CONFIRMED,
        startTime: new Date(now + 10 * DAY),
        endTime: new Date(now + 10 * DAY + 20 * 60 * 1000),
      },
    });
    futureId = future.id;
    await prisma.doctorReview.create({ data: { patientId, doctorId, rating: 5, comment: 'Recomand' } });
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { id: { in: [patientId, doctorUserId].filter(Boolean) } } });
    if (specialtyId) await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  it('înregistrarea salvează data consimțământului', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: patientId } });
    expect(user.gdprConsent).toBe(true);
    expect(user.gdprConsentAt).toBeInstanceOf(Date);
    expect(Math.abs(user.gdprConsentAt!.getTime() - Date.now())).toBeLessThan(5 * 60 * 1000);
  });

  it('GET /users/me/export: 401 fără sesiune', async () => {
    const res = await http().get('/api/users/me/export');
    expect(res.status).toBe(401);
  });

  it('GET /users/me/export: JSON descărcabil cu toate datele, fără passwordHash și clinicalNotes', async () => {
    const res = await http().get('/api/users/me/export').set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="medconnect-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    expect(res.body.account).toEqual(expect.objectContaining({ id: patientId, email, role: Role.PATIENT }));
    expect(res.body.consent.gdprConsent).toBe(true);
    expect(typeof res.body.consent.gdprConsentAt).toBe('string');
    expect(res.body.medicalRecord).toEqual(expect.objectContaining({ allergies: [] }));
    expect(res.body.appointments).toHaveLength(2);
    const past = res.body.appointments.find((a: { id: string }) => a.id === pastId);
    expect(past).toEqual(
      expect.objectContaining({
        status: AppointmentStatus.COMPLETED,
        specialty: `Specialitate GDPR ${runId}`,
        price: '120',
        doctor: expect.objectContaining({ name: 'Ana Medic', clinicName: 'Clinica GDPR' }),
        consultationNote: expect.objectContaining({ diagnosis: 'Hipertensiune', recommendations: 'Mișcare zilnică' }),
      }),
    );
    expect(res.body.reviews).toEqual([expect.objectContaining({ rating: 5, comment: 'Recomand' })]);

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('clinicalNotes');
    expect(raw).not.toContain('NOTA-INTERNA-SECRETA');
  });

  it('DELETE /users/me: 403 pentru medic', async () => {
    const login = await http().post('/api/auth/login').send({ email: doctorEmail, password });
    expect(login.status).toBe(200);
    const doctorCookie = (login.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');

    const res = await http().delete('/api/users/me').set('Cookie', doctorCookie).send({ password });
    expect(res.status).toBe(403);
    expect(res.body.message).toContain('se șterge prin administrator');
  });

  it('DELETE /users/me: 400 fără parolă și 401 cu parolă greșită, fără modificări', async () => {
    expect((await http().delete('/api/users/me').set('Cookie', cookie).send({})).status).toBe(400);
    const wrong = await http().delete('/api/users/me').set('Cookie', cookie).send({ password: 'Gresita123' });
    expect(wrong.status).toBe(401);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: patientId } });
    expect(user.email).toBe(email);
    expect(user.deletedAt).toBeNull();
  });

  it('DELETE /users/me: anonimizează, anulează viitoarele, păstrează trecutele, invalidează sesiunea', async () => {
    const res = await http().delete('/api/users/me').set('Cookie', cookie).send({ password });

    expect(res.status).toBe(200);
    expect(res.body.message).toContain('Contul a fost șters');
    expect(res.body.cancelledAppointments).toBe(1);
    const cleared = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cleared).toMatch(/medconnect_auth_token=;/);

    const user = await prisma.user.findUniqueOrThrow({
      where: { id: patientId },
      include: { medicalRecord: true, reviews: true },
    });
    expect(user).toEqual(
      expect.objectContaining({
        email: anonymizedEmail(patientId),
        firstName: 'Utilizator',
        lastName: 'șters',
        phoneNumber: null,
        gdprConsent: false,
        medicalRecord: null,
        reviews: [],
      }),
    );
    expect(user.deletedAt).toBeInstanceOf(Date);
    expect(user.passwordHash.startsWith('$argon2id$')).toBe(true);

    const past = await prisma.appointment.findUniqueOrThrow({ where: { id: pastId }, include: { consultationNote: true } });
    expect(past.status).toBe(AppointmentStatus.COMPLETED);
    expect(past.consultationNote?.clinicalNotes).toBe('NOTA-INTERNA-SECRETA');
    const future = await prisma.appointment.findUniqueOrThrow({ where: { id: futureId } });
    expect(future.status).toBe(AppointmentStatus.CANCELLED);
    expect(future.cancellationReason).toBe(ACCOUNT_DELETION_CANCELLATION_REASON);

    // Token-ul vechi (încă neexpirat) nu mai deschide sesiunea.
    expect((await http().get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
    expect((await http().get('/api/users/me/export').set('Cookie', cookie)).status).toBe(401);
    // Emailul vechi nu mai există: login imposibil.
    expect((await http().post('/api/auth/login').send({ email, password })).status).toBe(401);
  });

  it('migrația completează gdpr_consent_at = created_at doar pentru conturile cu consimțământ', async () => {
    const sql = readFileSync(
      join(__dirname, '../../../prisma/migrations/20261207100000_user_consent_date_and_deletion/migration.sql'),
      'utf8',
    );
    const statements = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    // Tabel temporar `users` cu forma de dinainte de migrare: în sesiune umbrește `public.users`,
    // deci SQL-ul migrației rulează pe el, iar la final tranzacția se anulează.
    const rows = await prisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          'CREATE TEMP TABLE "users" ("id" TEXT PRIMARY KEY, "gdpr_consent" BOOLEAN NOT NULL, "created_at" TIMESTAMP(3) NOT NULL) ON COMMIT DROP',
        );
        await tx.$executeRawUnsafe(
          `INSERT INTO pg_temp."users" VALUES ('a', true, '2025-03-01 10:00:00'), ('b', false, '2025-04-01 10:00:00')`,
        );
        for (const statement of statements) {
          await tx.$executeRawUnsafe(statement);
        }
        const result = await tx.$queryRawUnsafe<
          { id: string; gdpr_consent_at: Date | null; deleted_at: Date | null }[]
        >('SELECT "id", "gdpr_consent_at", "deleted_at" FROM pg_temp."users" ORDER BY "id"');
        throw Object.assign(new Error('rollback'), { rows: result });
      })
      .catch((e: { message: string; rows?: unknown }) => {
        if (e.message !== 'rollback') throw e;
        return e.rows as { id: string; gdpr_consent_at: Date | null; deleted_at: Date | null }[];
      });

    expect(rows).toEqual([
      { id: 'a', gdpr_consent_at: new Date('2025-03-01T10:00:00.000Z'), deleted_at: null },
      { id: 'b', gdpr_consent_at: null, deleted_at: null },
    ]);
  });
});
