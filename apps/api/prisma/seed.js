"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const argon2 = __importStar(require("argon2"));
const prisma = new client_1.PrismaClient();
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
    const createdSpecialties = {};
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
            role: client_1.Role.ADMIN,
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
            role: client_1.Role.PATIENT,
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
            role: client_1.Role.DOCTOR,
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
            approvalStatus: client_1.DoctorApprovalStatus.APPROVED,
            bio: 'Medic primar cardiolog cu peste 12 ani de experiență în ecocardiografie și prevenție cardiovasculară.',
            specialties: {
                create: [{ specialtyId: createdSpecialties['Cardiologie'] }],
            },
            consultationTypes: {
                create: [
                    { type: client_1.ConsultationType.IN_PERSON, durationMinutes: 30, price: 250 },
                    { type: client_1.ConsultationType.ONLINE, durationMinutes: 20, price: 180 },
                ],
            },
            weeklySchedules: {
                create: [
                    { dayOfWeek: client_1.DayOfWeek.MONDAY, startTime: '09:00', endTime: '17:00' },
                    { dayOfWeek: client_1.DayOfWeek.TUESDAY, startTime: '09:00', endTime: '17:00' },
                    { dayOfWeek: client_1.DayOfWeek.WEDNESDAY, startTime: '09:00', endTime: '17:00' },
                    { dayOfWeek: client_1.DayOfWeek.THURSDAY, startTime: '09:00', endTime: '17:00' },
                    { dayOfWeek: client_1.DayOfWeek.FRIDAY, startTime: '09:00', endTime: '14:00' },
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
            role: client_1.Role.DOCTOR,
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
            approvalStatus: client_1.DoctorApprovalStatus.APPROVED,
            bio: 'Medic specialist dermatolog, axat pe dermatoscopie și tratamente moderne.',
            specialties: {
                create: [{ specialtyId: createdSpecialties['Dermatologie'] }],
            },
            consultationTypes: {
                create: [
                    { type: client_1.ConsultationType.IN_PERSON, durationMinutes: 30, price: 200 },
                    { type: client_1.ConsultationType.ONLINE, durationMinutes: 20, price: 150 },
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
            role: client_1.Role.DOCTOR,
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
            approvalStatus: client_1.DoctorApprovalStatus.PENDING,
            bio: 'Medic neurolog în curs de aprobare a licenței.',
            specialties: {
                create: [{ specialtyId: createdSpecialties['Neurologie'] }],
            },
            consultationTypes: {
                create: [
                    { type: client_1.ConsultationType.IN_PERSON, durationMinutes: 40, price: 220 },
                ],
            },
        },
    });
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
//# sourceMappingURL=seed.js.map