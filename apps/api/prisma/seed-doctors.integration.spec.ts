import { randomUUID } from 'node:crypto';
import {
  AppointmentStatus,
  ConsultationType,
  DayOfWeek,
  DoctorApprovalStatus,
  PrismaClient,
  Role,
} from '@prisma/client';
import { SeedDoctor, seedDoctors } from './seed-doctors';

/**
 * seedDoctors pe PostgreSQL real. Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 * Folosește emailuri și o specialitate unice per rulare, șterse la final, ca să nu atingă datele demo.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('seedDoctors (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const email = (label: string) => `seed-test-${runId}-${label}@test.invalid`;
  const specialtyName = `Specialitate test ${runId}`;
  let specialtyIds: Record<string, string>;

  const doctor = (overrides: Partial<SeedDoctor> = {}): SeedDoctor => ({
    email: email('medic'),
    firstName: 'Test',
    lastName: 'Medic',
    phoneNumber: '+40700000001',
    clinicName: 'Clinica de test',
    city: 'București',
    experienceYears: 3,
    bio: 'Medic de test.',
    status: DoctorApprovalStatus.PENDING,
    specialties: [specialtyName],
    consultationTypes: [
      { type: ConsultationType.IN_PERSON, durationMinutes: 30, price: 200 },
      { type: ConsultationType.ONLINE, durationMinutes: 20, price: 150 },
    ],
    schedule: [{ dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '12:00' }],
    ...overrides,
  });

  const load = (userEmail: string) =>
    prisma.user.findUniqueOrThrow({
      where: { email: userEmail },
      include: {
        doctorProfile: {
          include: { specialties: true, consultationTypes: true, weeklySchedules: true, appointments: true },
        },
      },
    });

  beforeAll(async () => {
    const specialty = await prisma.specialty.create({ data: { name: specialtyName } });
    specialtyIds = { [specialtyName]: specialty.id };
  });

  afterAll(async () => {
    // Programările (onDelete: Cascade de la utilizator) dispar înaintea specialității (onDelete: Restrict).
    await prisma.user.deleteMany({ where: { email: { startsWith: `seed-test-${runId}-` } } });
    await prisma.specialty.deleteMany({ where: { name: specialtyName } });
    await prisma.$disconnect();
  });

  it('creează utilizatorul, profilul, specialitățile, tipurile de consultație și programul', async () => {
    await expect(seedDoctors(prisma, specialtyIds, [doctor()])).resolves.toBe(1);

    const user = await load(email('medic'));
    expect(user.role).toBe(Role.DOCTOR);
    expect(user.gdprConsent).toBe(true);
    const profile = user.doctorProfile!;
    expect(profile.approvalStatus).toBe(DoctorApprovalStatus.PENDING);
    expect(Number(profile.consultationFee)).toBe(200);
    expect(profile.specialties.map((s) => s.specialtyId)).toEqual([specialtyIds[specialtyName]]);
    expect(profile.consultationTypes).toHaveLength(2);
    expect(profile.weeklySchedules).toHaveLength(1);
  });

  it('la reseed sincronizează datele fără duplicate și păstrează parola, aprobarea și programările', async () => {
    const before = await load(email('medic'));
    const profileId = before.doctorProfile!.id;
    const patient = await prisma.user.create({
      data: { email: email('pacient'), passwordHash: 'x', firstName: 'Test', lastName: 'Pacient', role: Role.PATIENT },
    });
    await prisma.user.update({ where: { id: before.id }, data: { passwordHash: 'parola-schimbata' } });
    await prisma.doctorProfile.update({
      where: { id: profileId },
      data: { approvalStatus: DoctorApprovalStatus.APPROVED },
    });
    await prisma.appointment.create({
      data: {
        patientId: patient.id,
        doctorId: profileId,
        specialtyId: specialtyIds[specialtyName],
        type: ConsultationType.IN_PERSON,
        status: AppointmentStatus.CONFIRMED,
        startTime: new Date('2030-01-07T08:00:00Z'),
        endTime: new Date('2030-01-07T08:30:00Z'),
        price: 200,
      },
    });

    const changed = doctor({
      clinicName: 'Clinica nouă',
      consultationTypes: [{ type: ConsultationType.ONLINE, durationMinutes: 30, price: 180 }],
      schedule: [
        { dayOfWeek: DayOfWeek.TUESDAY, startTime: '10:00', endTime: '12:00' },
        { dayOfWeek: DayOfWeek.TUESDAY, startTime: '13:00', endTime: '15:00' },
      ],
    });
    await seedDoctors(prisma, specialtyIds, [changed]);
    await seedDoctors(prisma, specialtyIds, [changed]);

    const after = await load(email('medic'));
    const profile = after.doctorProfile!;
    expect(profile.id).toBe(profileId);
    expect(after.passwordHash).toBe('parola-schimbata');
    expect(profile.approvalStatus).toBe(DoctorApprovalStatus.APPROVED);
    expect(profile.clinicName).toBe('Clinica nouă');
    expect(Number(profile.consultationFee)).toBe(180);
    expect(profile.specialties).toHaveLength(1);
    expect(profile.consultationTypes.map((t) => t.type)).toEqual([ConsultationType.ONLINE]);
    expect(profile.weeklySchedules.map((s) => `${s.dayOfWeek} ${s.startTime}-${s.endTime}`).sort()).toEqual([
      'TUESDAY 10:00-12:00',
      'TUESDAY 13:00-15:00',
    ]);
    expect(profile.appointments).toHaveLength(1);
  });

  it('nu transformă în medic un cont existent cu alt rol și nu îi creează profil', async () => {
    await prisma.user.create({
      data: { email: email('admin'), passwordHash: 'x', firstName: 'Test', lastName: 'Admin', role: Role.ADMIN },
    });

    await expect(seedDoctors(prisma, specialtyIds, [doctor({ email: email('admin') })])).rejects.toThrow(
      /rolul ADMIN/,
    );

    const user = await load(email('admin'));
    expect(user.role).toBe(Role.ADMIN);
    expect(user.lastName).toBe('Admin');
    expect(user.doctorProfile).toBeNull();
  });

  it('o specialitate inexistentă oprește seed-ul înainte de orice scriere', async () => {
    const valid = doctor({ email: email('valid') });
    const invalid = doctor({ email: email('invalid'), specialties: ['Nu există'] });

    await expect(seedDoctors(prisma, specialtyIds, [valid, invalid])).rejects.toThrow(/Nu există/);

    const created = await prisma.user.count({ where: { email: { in: [valid.email, invalid.email] } } });
    expect(created).toBe(0);
  });
});
