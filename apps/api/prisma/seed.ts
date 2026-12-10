import { PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { seedDoctors, SEED_DOCTORS } from './seed-doctors';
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
  await prisma.user.upsert({
    where: { email: 'admin@medconnect.local' },
    update: {},
    create: {
      email: 'admin@medconnect.local',
      passwordHash,
      firstName: 'Admin',
      lastName: 'MedConnect',
      role: Role.ADMIN,
      gdprConsent: true,
      gdprConsentAt: new Date(),
    },
  });

  // Patient user
  await prisma.user.upsert({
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
      gdprConsentAt: new Date(),
      medicalRecord: {
        create: {
          allergies: ['Penicilină', 'Polen'],
          chronicConditions: ['Hipertensiune ușoară'],
          currentMedications: ['Noliprel 2.5mg'],
        },
      },
    },
  });

  // 3. Medici: profil, program săptămânal, tipuri de consultație (#123)
  const doctorCount = await seedDoctors(prisma, createdSpecialties);
  console.log(`Synced ${doctorCount} doctors.`);

  // 4. Istoric demonstrativ: programări trecute cu notițe și recomandări (#125, #126)
  const historicCount = await seedHistoricAppointments(prisma);
  console.log(`Seeded ${historicCount} historic appointments with consultation notes.`);

  console.log('Seeding completed successfully!');
  console.log('Demo Credentials:');
  console.log('  Admin:   admin@medconnect.local / Parola123!');
  console.log('  Patient: pacient@medconnect.local / Parola123!');
  console.log('  Doctors (password Parola123!):');
  for (const d of SEED_DOCTORS) {
    console.log(`    ${d.email} | ${d.specialties.join(', ')} | ${d.city} | ${d.status} la creare`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
