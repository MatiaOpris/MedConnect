import { PrismaClient, Role, DoctorApprovalStatus, ConsultationType, DayOfWeek } from '@prisma/client';
import * as argon2 from 'argon2';
import { seedHistoricAppointments } from './seed-history';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MedConnect database...');

  // 1. Specialties
  const specialtiesData = [
    { name: 'Cardiologie', description: 'Diagnostic și tratament al afecțiunilor inimii și vaselor sanguine' },
    { name: 'Dermatologie', description: 'Tratamentul bolilor de piele, păr și unghii' },
    { name: 'Neurologie', description: 'Tratamentul bolilor sistemului nervos central și periferic' },
    { name: 'Pediatrie', description: 'Îngrijire medicală pentru bebeluși, copii și adolescenți' },
    { name: 'Medicină Generală', description: 'Asistență medicală primară și preventivă' },
    { name: 'Oftalmologie', description: 'Sănătatea ochilor și a vederii' },
    { name: 'Psihiatrie', description: 'Sănătate mintală, diagnostic și suport terapeutic' },
    { name: 'Ortopedie', description: 'Afecțiuni ale sistemului osteoarticular și muscular' },
  ];

  const createdSpecialties: Record<string, string> = {};
  for (const s of specialtiesData) {
    const specialty = await prisma.specialty.upsert({
      where: { name: s.name },
      update: {},
      create: s,
    });
    createdSpecialties[s.name] = specialty.id;
  }
  console.log(`Created ${Object.keys(createdSpecialties).length} specialties.`);

  // 2. Demo Users
  const passwordHash = await argon2.hash('Parola123!');

  // Admin user
  const admin = await prisma.user.upsert({
    where: { email: 'admin@medconnect.local' },
    update: {},
    create: {
      email: 'admin@medconnect.local',
      passwordHash,
      firstName: 'Admin',
      lastName: 'MedConnect',
      role: Role.ADMIN,
      gdprConsent: true,
    },
  });

  // Patient user
  const patient = await prisma.user.upsert({
    where: { email: 'pacient@medconnect.local' },
    update: {},
    create: {
      email: 'pacient@medconnect.local',
      passwordHash,
      firstName: 'Ioan',
      lastName: 'Popa',
      phoneNumber: '+40721000111',
      role: Role.PATIENT,
      gdprConsent: true,
      medicalRecord: {
        create: {
          allergies: ['Penicilină', 'Polen'],
          chronicConditions: ['Hipertensiune ușoară'],
          currentMedications: ['Noliprel 2.5mg'],
        },
      },
    },
  });

  // Approved Doctor 1
  const doctor1User = await prisma.user.upsert({
    where: { email: 'dr.popescu@medconnect.local' },
    update: {},
    create: {
      email: 'dr.popescu@medconnect.local',
      passwordHash,
      firstName: 'Andrei',
      lastName: 'Popescu',
      phoneNumber: '+40722334455',
      role: Role.DOCTOR,
      gdprConsent: true,
    },
  });

  const doctor1Profile = await prisma.doctorProfile.upsert({
    where: { userId: doctor1User.id },
    update: {},
    create: {
      userId: doctor1User.id,
      clinicName: 'CardioMed Center',
      city: 'București',
      experienceYears: 12,
      consultationFee: 250.0,
      approvalStatus: DoctorApprovalStatus.APPROVED,
      bio: 'Medic primar cardiolog cu peste 12 ani de experiență în ecocardiografie și prevenție cardiovasculară.',
      specialties: {
        create: [{ specialtyId: createdSpecialties['Cardiologie'] }],
      },
      consultationTypes: {
        create: [
          { type: ConsultationType.IN_PERSON, durationMinutes: 30, price: 250 },
          { type: ConsultationType.ONLINE, durationMinutes: 20, price: 180 },
        ],
      },
      weeklySchedules: {
        create: [
          { dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: DayOfWeek.TUESDAY, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: DayOfWeek.WEDNESDAY, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: DayOfWeek.THURSDAY, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: DayOfWeek.FRIDAY, startTime: '09:00', endTime: '14:00' },
        ],
      },
    },
  });

  // Approved Doctor 2
  const doctor2User = await prisma.user.upsert({
    where: { email: 'dr.ionescu@medconnect.local' },
    update: {},
    create: {
      email: 'dr.ionescu@medconnect.local',
      passwordHash,
      firstName: 'Elena',
      lastName: 'Ionescu',
      phoneNumber: '+40733445566',
      role: Role.DOCTOR,
      gdprConsent: true,
    },
  });

  await prisma.doctorProfile.upsert({
    where: { userId: doctor2User.id },
    update: {},
    create: {
      userId: doctor2User.id,
      clinicName: 'DermaHealth Clinic',
      city: 'Cluj-Napoca',
      experienceYears: 8,
      consultationFee: 200.0,
      approvalStatus: DoctorApprovalStatus.APPROVED,
      bio: 'Medic specialist dermatolog, axat pe dermatoscopie și tratamente moderne.',
      specialties: {
        create: [{ specialtyId: createdSpecialties['Dermatologie'] }],
      },
      consultationTypes: {
        create: [
          { type: ConsultationType.IN_PERSON, durationMinutes: 30, price: 200 },
          { type: ConsultationType.ONLINE, durationMinutes: 20, price: 150 },
        ],
      },
    },
  });

  // Pending Doctor 3 (Unapproved - for Sprint 2 Admin testing)
  const doctor3User = await prisma.user.upsert({
    where: { email: 'dr.vasilescu@medconnect.local' },
    update: {},
    create: {
      email: 'dr.vasilescu@medconnect.local',
      passwordHash,
      firstName: 'Radu',
      lastName: 'Vasilescu',
      phoneNumber: '+40744556677',
      role: Role.DOCTOR,
      gdprConsent: true,
    },
  });

  await prisma.doctorProfile.upsert({
    where: { userId: doctor3User.id },
    update: {},
    create: {
      userId: doctor3User.id,
      clinicName: 'NeuroConsult',
      city: 'Timișoara',
      experienceYears: 5,
      consultationFee: 220.0,
      approvalStatus: DoctorApprovalStatus.PENDING,
      bio: 'Medic neurolog în curs de aprobare a licenței.',
      specialties: {
        create: [{ specialtyId: createdSpecialties['Neurologie'] }],
      },
      consultationTypes: {
        create: [
          { type: ConsultationType.IN_PERSON, durationMinutes: 40, price: 220 },
        ],
      },
    },
  });

  // 3. Istoric demonstrativ: programări trecute cu notițe și recomandări (#125, #126)
  const historicCount = await seedHistoricAppointments(prisma);
  console.log(`Seeded ${historicCount} historic appointments with consultation notes.`);

  console.log('Seeding completed successfully!');
  console.log('Demo Credentials:');
  console.log('  Admin:   admin@medconnect.local / Parola123!');
  console.log('  Patient: pacient@medconnect.local / Parola123!');
  console.log('  Doctor:  dr.popescu@medconnect.local / Parola123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
