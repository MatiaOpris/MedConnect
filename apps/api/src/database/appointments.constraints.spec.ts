import { randomUUID } from 'node:crypto';
import { AppointmentStatus, ConsultationType, PrismaClient, Role } from '@prisma/client';

/**
 * Test de integrare pe PostgreSQL real: verifică ce aplică baza de date însăși pe tabelul `appointments`.
 *
 * Rulează automat în CI (variabila CI=true; serviciul Postgres și migrațiile sunt pregătite în workflow).
 * Local este oprit implicit, ca să nu scrie în baza ta de dezvoltare. Pornește-l cu:
 *   RUN_DB_TESTS=1 npm test --workspace=@medconnect/api
 * (necesită PostgreSQL pornit și migrațiile aplicate: npm run docker:up && npm run db:deploy)
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('appointments – constrângeri la nivel de bază de date', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];
  let specialtyId: string;
  let patientId: string;
  let doctorId: string;
  let otherDoctorId: string;

  const at = (hour: number, minute = 0) => new Date(Date.UTC(2030, 0, 15, hour, minute));

  const makeAppointment = (
    start: Date,
    end: Date,
    overrides: { doctorId?: string; status?: AppointmentStatus } = {},
  ) =>
    prisma.appointment.create({
      data: {
        patientId,
        doctorId: overrides.doctorId ?? doctorId,
        specialtyId,
        type: ConsultationType.IN_PERSON,
        startTime: start,
        endTime: end,
        price: 150,
        ...(overrides.status ? { status: overrides.status } : {}),
      },
    });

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
    return user.doctorProfile!.id;
  };

  beforeAll(async () => {
    const specialty = await prisma.specialty.create({ data: { name: `db-test-${runId}` } });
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

    doctorId = await makeDoctor('a');
    otherDoctorId = await makeDoctor('b');
  });

  afterAll(async () => {
    // Ștergerea utilizatorilor șterge în cascadă profilurile și programările create de test.
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  it('salvează o programare validă, cu starea implicită PENDING', async () => {
    const appointment = await makeAppointment(at(9), at(9, 30));

    expect(appointment.status).toBe(AppointmentStatus.PENDING);
    expect(appointment.doctorId).toBe(doctorId);
    expect(appointment.patientId).toBe(patientId);
  });

  it('respinge un interval cu sfârșitul înaintea începutului', async () => {
    await expect(makeAppointment(at(11), at(10))).rejects.toThrow(/appointments_time_range_check/);
  });

  it('respinge un interval de durată zero', async () => {
    await expect(makeAppointment(at(11), at(11))).rejects.toThrow(/appointments_time_range_check/);
  });

  it('respinge o programare suprapusă pentru același medic', async () => {
    await makeAppointment(at(12), at(13));

    await expect(makeAppointment(at(12, 30), at(13, 30))).rejects.toThrow(
      /no_overlapping_appointments/,
    );
  });

  it('permite programări consecutive (sfârșitul uneia = începutul alteia)', async () => {
    await makeAppointment(at(14), at(14, 30));

    await expect(makeAppointment(at(14, 30), at(15))).resolves.toMatchObject({
      status: AppointmentStatus.PENDING,
    });
  });

  it('permite aceeași oră la medici diferiți', async () => {
    await makeAppointment(at(16), at(16, 30));

    await expect(
      makeAppointment(at(16), at(16, 30), { doctorId: otherDoctorId }),
    ).resolves.toBeDefined();
  });

  it.each([AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED])(
    'o programare %s nu blochează intervalul',
    async (status) => {
      const start = status === AppointmentStatus.CANCELLED ? at(17) : at(18);
      const end = status === AppointmentStatus.CANCELLED ? at(17, 30) : at(18, 30);

      await makeAppointment(start, end, { status });

      await expect(makeAppointment(start, end)).resolves.toBeDefined();
    },
  );
});
