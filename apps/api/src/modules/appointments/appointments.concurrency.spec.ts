import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, DoctorApprovalStatus, Role } from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { PrismaService } from '../../database/prisma.service';
import { localToUtc } from '../doctors/availability';

/**
 * Concurență la rezervare (#26): N pacienți cer simultan același slot, pe PostgreSQL real.
 * Aplicația, autentificarea JWT și constrângerea no_overlapping_appointments sunt cele reale.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

const PATIENTS = 6;
const ROUNDS = 5;
const ACTIVE = { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] };

describeDb('POST /api/appointments — rezervări simultane (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);
  const patients: { id: string; token: string }[] = [];
  let app: INestApplication;
  let prisma: PrismaService;
  let doctorId: string;
  let specialtyId: string;

  const makeUser = (label: string, role: Role) =>
    prisma.user.create({
      data: {
        email: `race-${runId}-${label}@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: 'Test',
        lastName: label,
        role,
      },
    });

  /** Ora 10:00 (fusul clinicii), peste `daysAhead` zile: mereu în viitor și în program. */
  const slot = (daysAhead: number) => {
    const day = new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
    return localToUtc(day, 10 * 60, 'Europe/Bucharest');
  };

  const book = (token: string, startTime: Date) =>
    request(app.getHttpServer())
      .post('/api/appointments')
      .set('Authorization', `Bearer ${token}`)
      .send({ doctorId, specialtyId, type: 'IN_PERSON', startTime: startTime.toISOString() });

  /**
   * Lansează câte o cerere pentru fiecare pacient și ține inserările pe loc până când toate
   * au trecut de verificarea prealabilă de suprapunere. Astfel cursa ajunge sigur la baza de
   * date, nu depinde de norocul planificării.
   */
  const race = async (startTime: Date) => {
    const original = prisma.$transaction.bind(prisma) as (...args: unknown[]) => Promise<unknown>;
    let arrived = 0;
    let release!: () => void;
    const allArrived = new Promise<void>((resolve) => (release = resolve));
    const spy = jest.spyOn(prisma, '$transaction').mockImplementation((async (...args: unknown[]) => {
      if (++arrived === PATIENTS) release();
      await allArrived;
      return original(...args);
    }) as never);
    try {
      const responses = await Promise.all(patients.map(({ token }) => book(token, startTime)));
      expect(arrived).toBe(PATIENTS);
      return responses;
    } finally {
      spy.mockRestore();
    }
  };

  const expectSingleWinner = async (responses: request.Response[], startTime: Date) => {
    expect(responses.map((r) => r.status).sort()).toEqual([201, ...Array(PATIENTS - 1).fill(409)]);
    const rows = await prisma.appointment.findMany({ where: { doctorId, startTime, status: ACTIVE } });
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(responses.find((r) => r.status === 201)!.body.id);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.listen(0);
    prisma = app.get(PrismaService);
    const jwt = app.get(JwtService, { strict: false });

    specialtyId = (await prisma.specialty.create({ data: { name: `Race ${runId}` } })).id;
    const doctorUser = await makeUser('doctor', Role.DOCTOR);
    const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
    doctorId = (
      await prisma.doctorProfile.create({
        data: {
          userId: doctorUser.id,
          clinicName: 'Clinica de test',
          approvalStatus: DoctorApprovalStatus.APPROVED,
          specialties: { create: { specialtyId } },
          weeklySchedules: {
            create: days.map((dayOfWeek) => ({ dayOfWeek, startTime: '09:00', endTime: '17:00' })),
          },
        },
      })
    ).id;

    for (let i = 0; i < PATIENTS; i++) {
      const user = await makeUser(`patient${i}`, Role.PATIENT);
      patients.push({ id: user.id, token: jwt.sign({ sub: user.id, email: user.email, role: user.role }) });
    }
  });

  afterAll(async () => {
    if (prisma) {
      if (doctorId) await prisma.appointment.deleteMany({ where: { doctorId } });
      await prisma.user.deleteMany({ where: { email: { startsWith: `race-${runId}-` } } });
      if (specialtyId) await prisma.specialty.delete({ where: { id: specialtyId } });
    }
    await app?.close();
  });

  it.each(Array.from({ length: ROUNDS }, (_, i) => i + 1))(
    'runda %i: exact un 201, restul 409 și o singură programare în DB',
    async (round) => {
      const startTime = slot(7 + round);
      await expectSingleWinner(await race(startTime), startTime);
    },
  );

  it('o programare anulată eliberează slotul, iar o nouă cursă are din nou un singur câștigător', async () => {
    const startTime = slot(20);
    const first = await book(patients[0].token, startTime);
    expect(first.status).toBe(201);
    expect((await book(patients[1].token, startTime)).status).toBe(409);

    const cancel = await request(app.getHttpServer())
      .patch(`/api/appointments/${first.body.id}/cancel`)
      .set('Authorization', `Bearer ${patients[0].token}`)
      .send({});
    expect(cancel.status).toBe(200);

    await expectSingleWinner(await race(startTime), startTime);
    expect(await prisma.appointment.count({ where: { doctorId, startTime } })).toBe(2);
  });
});
