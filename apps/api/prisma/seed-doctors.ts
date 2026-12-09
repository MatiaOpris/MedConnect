import { ConsultationType, DayOfWeek, DoctorApprovalStatus, PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';

export const SEED_PASSWORD = 'Parola123!';

export interface SeedConsultationType {
  type: ConsultationType;
  durationMinutes: number;
  price: number;
}

export interface SeedScheduleInterval {
  dayOfWeek: DayOfWeek;
  startTime: string; // "HH:mm", ora României (Europe/Bucharest)
  endTime: string;
}

export interface SeedDoctor {
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  clinicName: string;
  city: string;
  experienceYears: number;
  bio: string;
  status: DoctorApprovalStatus;
  specialties: string[];
  consultationTypes: SeedConsultationType[];
  schedule: SeedScheduleInterval[];
}

const { MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY, SATURDAY } = DayOfWeek;
const { IN_PERSON, ONLINE } = ConsultationType;

const WEEKDAYS = [MONDAY, TUESDAY, WEDNESDAY, THURSDAY, FRIDAY];

// Programul se scrie ca intervale separate (fără isBreak): pauza de prânz = două intervale în aceeași zi.
const on = (days: DayOfWeek[], ...intervals: Array<[string, string]>): SeedScheduleInterval[] =>
  days.flatMap((dayOfWeek) => intervals.map(([startTime, endTime]) => ({ dayOfWeek, startTime, endTime })));

export const SEED_DOCTORS: SeedDoctor[] = [
  // Tarifele, duratele și programul lui Popescu sunt fixate de docs/demo-scenario-script.md (#124).
  // 45 min nu împart exact 09:00–17:00: ultimele 30 de minute din zi rămân doar pentru consultații online.
  {
    email: 'dr.popescu@medconnect.local',
    firstName: 'Andrei',
    lastName: 'Popescu',
    phoneNumber: '+40722334455',
    clinicName: 'CardioMed Center',
    city: 'București',
    experienceYears: 12,
    bio: 'Medic primar cardiolog cu peste 12 ani de experiență în ecocardiografie și prevenție cardiovasculară.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Cardiologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 45, price: 250 },
      { type: ONLINE, durationMinutes: 30, price: 200 },
    ],
    schedule: on(WEEKDAYS, ['09:00', '17:00']),
  },
  {
    email: 'dr.teodorescu@medconnect.local',
    firstName: 'Mihai',
    lastName: 'Teodorescu',
    phoneNumber: '+40722100201',
    clinicName: 'Clinica Inima Sănătoasă',
    city: 'București',
    experienceYears: 15,
    bio: 'Medic specialist cardiolog, cu experiență în hipertensiune arterială și monitorizare Holter.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Cardiologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 30, price: 220 },
      { type: ONLINE, durationMinutes: 20, price: 170 },
    ],
    schedule: on(WEEKDAYS, ['12:00', '20:00']),
  },
  {
    email: 'dr.ionescu@medconnect.local',
    firstName: 'Elena',
    lastName: 'Ionescu',
    phoneNumber: '+40733445566',
    clinicName: 'DermaHealth Clinic',
    city: 'Cluj-Napoca',
    experienceYears: 8,
    bio: 'Medic specialist dermatolog, axat pe dermatoscopie și tratamente moderne.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Dermatologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 30, price: 200 },
      { type: ONLINE, durationMinutes: 20, price: 150 },
    ],
    schedule: on(WEEKDAYS, ['09:00', '13:00'], ['14:00', '17:00']),
  },
  {
    email: 'dr.enache@medconnect.local',
    firstName: 'Raluca',
    lastName: 'Enache',
    phoneNumber: '+40722100202',
    clinicName: 'Derma Estetic București',
    city: 'București',
    experienceYears: 10,
    bio: 'Medic dermatolog, consultații pentru acnee, alergii cutanate și controlul aluniților.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Dermatologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 30, price: 200 },
      { type: ONLINE, durationMinutes: 20, price: 150 },
    ],
    schedule: [...on([TUESDAY, THURSDAY], ['10:00', '18:00']), ...on([SATURDAY], ['09:00', '13:00'])],
  },
  {
    email: 'dr.dumitrescu@medconnect.local',
    firstName: 'Cristina',
    lastName: 'Dumitrescu',
    phoneNumber: '+40722100203',
    clinicName: 'NeuroCare Iași',
    city: 'Iași',
    experienceYears: 14,
    bio: 'Medic primar neurolog, specializat în cefalee, epilepsie și boli neurodegenerative.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Neurologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 40, price: 230 },
      { type: ONLINE, durationMinutes: 20, price: 160 },
    ],
    schedule: on([MONDAY, TUESDAY, WEDNESDAY, THURSDAY], ['08:00', '16:00']),
  },
  {
    email: 'dr.marin@medconnect.local',
    firstName: 'Ana',
    lastName: 'Marin',
    phoneNumber: '+40722100204',
    clinicName: 'Clinica Familia Timișoara',
    city: 'Timișoara',
    experienceYears: 9,
    bio: 'Medic pediatru și de familie, consultații pentru copii și adulți, vaccinări și control periodic.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Pediatrie', 'Medicină Generală'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 20, price: 150 },
      { type: ONLINE, durationMinutes: 20, price: 100 },
    ],
    schedule: [...on(WEEKDAYS, ['08:00', '12:00'], ['13:00', '16:00']), ...on([SATURDAY], ['09:00', '13:00'])],
  },
  {
    email: 'dr.stan@medconnect.local',
    firstName: 'Bogdan',
    lastName: 'Stan',
    phoneNumber: '+40722100205',
    clinicName: 'MedFamily București',
    city: 'București',
    experienceYears: 6,
    bio: 'Medic de familie, asistență primară, bilanțuri de sănătate și prescrierea tratamentelor cronice.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Medicină Generală'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 20, price: 120 },
      { type: ONLINE, durationMinutes: 20, price: 90 },
    ],
    schedule: on(WEEKDAYS, ['08:00', '14:00']),
  },
  {
    email: 'dr.rusu@medconnect.local',
    firstName: 'Ioana',
    lastName: 'Rusu',
    phoneNumber: '+40722100206',
    clinicName: 'VisionPlus Cluj',
    city: 'Cluj-Napoca',
    experienceYears: 11,
    bio: 'Medic oftalmolog, consultații de vedere, fund de ochi și monitorizarea glaucomului.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Oftalmologie'],
    consultationTypes: [
      { type: IN_PERSON, durationMinutes: 30, price: 220 },
      { type: ONLINE, durationMinutes: 20, price: 150 },
    ],
    schedule: on([MONDAY, WEDNESDAY, FRIDAY], ['09:00', '17:00']),
  },
  {
    email: 'dr.georgiu@medconnect.local',
    firstName: 'Laura',
    lastName: 'Georgiu',
    phoneNumber: '+40722100207',
    clinicName: 'MindWell Iași',
    city: 'Iași',
    experienceYears: 13,
    bio: 'Medic psihiatru, psihoterapie și suport pentru anxietate, depresie și tulburări de somn, exclusiv online.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Psihiatrie'],
    consultationTypes: [{ type: ONLINE, durationMinutes: 60, price: 250 }],
    schedule: on(WEEKDAYS, ['10:00', '14:00'], ['15:00', '19:00']),
  },
  {
    email: 'dr.moldovan@medconnect.local',
    firstName: 'Victor',
    lastName: 'Moldovan',
    phoneNumber: '+40722100208',
    clinicName: 'OrtoMed Timișoara',
    city: 'Timișoara',
    experienceYears: 16,
    bio: 'Medic ortoped, afecțiuni ale articulațiilor, leziuni sportive și recuperare post-traumatică.',
    status: DoctorApprovalStatus.APPROVED,
    specialties: ['Ortopedie'],
    consultationTypes: [{ type: IN_PERSON, durationMinutes: 30, price: 230 }],
    schedule: on(WEEKDAYS, ['09:00', '17:00']),
  },
  {
    email: 'dr.vasilescu@medconnect.local',
    firstName: 'Radu',
    lastName: 'Vasilescu',
    phoneNumber: '+40744556677',
    clinicName: 'NeuroConsult',
    city: 'Timișoara',
    experienceYears: 5,
    bio: 'Medic neurolog în curs de aprobare a licenței.',
    status: DoctorApprovalStatus.PENDING,
    specialties: ['Neurologie'],
    consultationTypes: [{ type: IN_PERSON, durationMinutes: 40, price: 220 }],
    schedule: [],
  },
];

/** Timpul maxim al tranzacției per medic; implicitul Prisma (5s) e prea strâns pe o bază de date la distanță. */
const DOCTOR_TX_TIMEOUT_MS = 20_000;

// consultationFee din profil = prețul IN_PERSON sau, dacă nu există, cel ONLINE.
export function profileFee(doctor: Pick<SeedDoctor, 'email' | 'consultationTypes'>): number {
  const types = doctor.consultationTypes;
  const fee = types.find((t) => t.type === IN_PERSON) ?? types.find((t) => t.type === ONLINE);
  if (!fee) throw new Error(`Medicul ${doctor.email} nu are niciun tip de consultație.`);
  return fee.price;
}

/**
 * Verifică toată lista înainte de orice scriere, ca o greșeală la un medic să nu lase seed-ul pe jumătate aplicat.
 * Aruncă o singură eroare care enumeră toate problemele găsite.
 */
export function validateSeedDoctors(doctors: SeedDoctor[], specialtyIds: Record<string, string>): void {
  const problems: string[] = [];
  const seenEmails = new Set<string>();

  for (const d of doctors) {
    if (seenEmails.has(d.email)) problems.push(`${d.email}: email duplicat`);
    seenEmails.add(d.email);

    if (d.specialties.length === 0) problems.push(`${d.email}: nicio specialitate`);
    d.specialties
      .filter((name) => !specialtyIds[name])
      .forEach((name) => problems.push(`${d.email}: specialitate inexistentă „${name}"`));

    if (d.consultationTypes.length === 0) problems.push(`${d.email}: niciun tip de consultație`);
    const types = d.consultationTypes.map((t) => t.type);
    if (new Set(types).size !== types.length) problems.push(`${d.email}: tip de consultație duplicat`);
  }

  if (problems.length > 0) {
    throw new Error(['Seed medici invalid:', ...problems].join('\n  - '));
  }
}

/**
 * Sincronizează medicii din SEED_DOCTORS la fiecare rulare, câte o tranzacție per medic:
 * - numele, telefonul și profilul (clinică, oraș, bio, tarif) se actualizează;
 * - specialitățile, tipurile de consultație și programul se șterg și se recreează;
 * - statusul de aprobare se setează doar la creare, ca deciziile luate de admin din UI să rămână;
 * - parola, rolul, programările și notițele existente nu sunt atinse.
 * Dacă un email din seed aparține deja unui cont care nu este medic, seed-ul se oprește cu eroare
 * în loc să schimbe rolul contului.
 */
export async function seedDoctors(
  prisma: PrismaClient,
  specialtyIds: Record<string, string>,
  doctors: SeedDoctor[] = SEED_DOCTORS,
): Promise<number> {
  validateSeedDoctors(doctors, specialtyIds);
  const passwordHash = await argon2.hash(SEED_PASSWORD);

  for (const d of doctors) {
    await prisma.$transaction(
      async (tx) => {
        const user = await tx.user.upsert({
          where: { email: d.email },
          update: { firstName: d.firstName, lastName: d.lastName, phoneNumber: d.phoneNumber },
          create: {
            email: d.email,
            passwordHash,
            firstName: d.firstName,
            lastName: d.lastName,
            phoneNumber: d.phoneNumber,
            role: Role.DOCTOR,
            gdprConsent: true,
            gdprConsentAt: new Date(),
          },
        });
        if (user.role !== Role.DOCTOR) {
          throw new Error(`Contul ${d.email} există deja cu rolul ${user.role}; seed-ul nu îl transformă în medic.`);
        }

        const profileData = {
          clinicName: d.clinicName,
          city: d.city,
          experienceYears: d.experienceYears,
          consultationFee: profileFee(d),
          bio: d.bio,
        };
        const profile = await tx.doctorProfile.upsert({
          where: { userId: user.id },
          update: profileData,
          create: { userId: user.id, approvalStatus: d.status, ...profileData },
        });

        await tx.doctorSpecialty.deleteMany({ where: { doctorId: profile.id } });
        await tx.doctorConsultationType.deleteMany({ where: { doctorId: profile.id } });
        await tx.weeklySchedule.deleteMany({ where: { doctorId: profile.id } });

        await tx.doctorSpecialty.createMany({
          data: d.specialties.map((name) => ({ doctorId: profile.id, specialtyId: specialtyIds[name] })),
        });
        await tx.doctorConsultationType.createMany({
          data: d.consultationTypes.map((t) => ({ doctorId: profile.id, ...t })),
        });
        if (d.schedule.length > 0) {
          await tx.weeklySchedule.createMany({
            data: d.schedule.map((s) => ({ doctorId: profile.id, ...s, isBreak: false })),
          });
        }
      },
      { timeout: DOCTOR_TX_TIMEOUT_MS },
    );
  }

  return doctors.length;
}
