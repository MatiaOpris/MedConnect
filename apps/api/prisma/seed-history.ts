import { AppointmentStatus, ConsultationType, PrismaClient } from '@prisma/client';

/**
 * Istoric demonstrativ pentru pacientul demo (pacient@medconnect.local): programări trecute
 * cu notițe de consultație și recomandări, ca pagina de istoric să nu fie goală la primul demo.
 *
 * - Idempotent: fiecare programare are un ID fix și se face upsert, deci `npm run db:seed`
 *   poate fi rulat de oricâte ori fără duplicate.
 * - Datele sunt relative la ziua primei rulări (ex. „acum 60 de zile") și nu se mută la reseed.
 * - Conținut fictiv, doar pentru demonstrație; nu reprezintă sfaturi medicale.
 */

const PATIENT_EMAIL = 'pacient@medconnect.local';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

interface HistoricAppointment {
  id: string;
  doctorEmail: string;
  specialty: string;
  type: ConsultationType;
  daysAgo: number;
  /** Ora de început, în UTC (10:00 la București = 07:00 sau 08:00 UTC). */
  startHourUtc: number;
  durationMinutes: number;
  price: number;
  status: AppointmentStatus;
  cancellationReason?: string;
  note?: {
    diagnosis: string;
    clinicalNotes: string;
    recommendations: string;
    aiSummary: string;
  };
}

export const HISTORIC_APPOINTMENTS: HistoricAppointment[] = [
  {
    id: '00000000-0000-4000-8000-000000000a01',
    doctorEmail: 'dr.popescu@medconnect.local',
    specialty: 'Cardiologie',
    type: ConsultationType.IN_PERSON,
    daysAgo: 120,
    startHourUtc: 7,
    durationMinutes: 30,
    price: 250,
    status: AppointmentStatus.COMPLETED,
    note: {
      diagnosis: 'Hipertensiune arterială grad I',
      clinicalNotes:
        'TA 148/92 mmHg, AV 78 bpm. ECG: ritm sinusal, fără modificări de segment ST. Fără simptome de alarmă.',
      recommendations:
        'Măsurați tensiunea dimineața și seara și notați valorile. Reduceți sarea din alimentație. Continuați tratamentul actual. Revenire la control peste 3 luni.',
      aiSummary:
        'Tensiunea dumneavoastră este ușor crescută, dar inima funcționează normal. Urmăriți tensiunea acasă, mâncați mai puțin sărat și reveniți la control peste 3 luni.',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000a02',
    doctorEmail: 'dr.ionescu@medconnect.local',
    specialty: 'Dermatologie',
    type: ConsultationType.ONLINE,
    daysAgo: 90,
    startHourUtc: 8,
    durationMinutes: 20,
    price: 150,
    status: AppointmentStatus.COMPLETED,
    note: {
      diagnosis: 'Dermatită de contact ușoară',
      clinicalNotes:
        'Eritem și prurit pe antebrațe, fără leziuni suprainfectate. Pacientul este alergic la penicilină.',
      recommendations:
        'Aplicați cremă emolientă de două ori pe zi. Evitați contactul cu detergenți și substanțele iritante. Dacă simptomele persistă peste 10 zile, programați o consultație la cabinet.',
      aiSummary:
        'Pielea de pe antebrațe este iritată în urma contactului cu o substanță. Folosiți o cremă hidratantă și evitați detergenții. Dacă nu se ameliorează în 10 zile, veniți la cabinet.',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000a03',
    doctorEmail: 'dr.popescu@medconnect.local',
    specialty: 'Cardiologie',
    type: ConsultationType.ONLINE,
    daysAgo: 60,
    startHourUtc: 9,
    durationMinutes: 20,
    price: 180,
    status: AppointmentStatus.COMPLETED,
    note: {
      diagnosis: 'Hipertensiune arterială – evoluție favorabilă',
      clinicalNotes:
        'Valori la domiciliu în jur de 135/85 mmHg pe parcursul ultimelor 4 săptămâni. Aderență bună la tratament.',
      recommendations:
        'Continuați medicația și monitorizarea tensiunii. Mers alert 30 de minute pe zi. Programați o ecografie cardiacă de control.',
      aiSummary:
        'Tensiunea s-a îmbunătățit și tratamentul funcționează. Continuați la fel, mișcați-vă zilnic și faceți o ecografie cardiacă de control.',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000a04',
    doctorEmail: 'dr.ionescu@medconnect.local',
    specialty: 'Dermatologie',
    type: ConsultationType.IN_PERSON,
    daysAgo: 45,
    startHourUtc: 10,
    durationMinutes: 30,
    price: 200,
    status: AppointmentStatus.CANCELLED,
    cancellationReason: 'Pacientul a anulat din cauza unei deplasări.',
  },
  {
    id: '00000000-0000-4000-8000-000000000a05',
    doctorEmail: 'dr.popescu@medconnect.local',
    specialty: 'Cardiologie',
    type: ConsultationType.IN_PERSON,
    daysAgo: 21,
    startHourUtc: 11,
    durationMinutes: 30,
    price: 250,
    status: AppointmentStatus.COMPLETED,
    note: {
      diagnosis: 'Hipertrofie ventriculară stângă ușoară, funcție sistolică păstrată',
      clinicalNotes:
        'Ecocardiografie: FEVS 60%, pereți ventriculari ușor îngroșați, valve fără modificări semnificative. TA 138/86 mmHg.',
      recommendations:
        'Controlul tensiunii rămâne prioritar. Evitați efortul fizic intens fără acordul medicului. Control cardiologic peste 6 luni sau mai devreme dacă apar palpitații, dureri în piept sau lipsă de aer.',
      aiSummary:
        'Ecografia arată că inima pompează bine, cu o ușoară îngroșare a pereților din cauza tensiunii. Păstrați tensiunea sub control și reveniți peste 6 luni, sau mai repede dacă apar dureri în piept sau lipsă de aer.',
    },
  },
  {
    id: '00000000-0000-4000-8000-000000000a06',
    doctorEmail: 'dr.ionescu@medconnect.local',
    specialty: 'Dermatologie',
    type: ConsultationType.IN_PERSON,
    daysAgo: 10,
    startHourUtc: 12,
    durationMinutes: 30,
    price: 200,
    status: AppointmentStatus.COMPLETED,
    note: {
      diagnosis: 'Nev melanocitar benign',
      clinicalNotes: 'Dermatoscopie: nev simetric, margini regulate, culoare uniformă. Fără semne de atipie.',
      recommendations:
        'Folosiți protecție solară SPF 50 și evitați expunerea între orele 11 și 16. Autoexaminați pielea lunar. Control dermatologic anual.',
      aiSummary:
        'Aluniță benignă, fără semne îngrijorătoare. Protejați-vă de soare, verificați-vă pielea lunar și reveniți la control o dată pe an.',
    },
  },
];

/** Ultima zi lucrătoare (luni–vineri) la sau înaintea datei date. */
function previousWeekday(date: Date): Date {
  const result = new Date(date);
  while (result.getUTCDay() === 0 || result.getUTCDay() === 6) {
    result.setTime(result.getTime() - DAY_MS);
  }
  return result;
}

export function startOf(item: HistoricAppointment, now: Date = new Date()): Date {
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const day = previousWeekday(new Date(today.getTime() - item.daysAgo * DAY_MS));
  return new Date(day.getTime() + item.startHourUtc * HOUR_MS);
}

export async function seedHistoricAppointments(prisma: PrismaClient): Promise<number> {
  const patient = await prisma.user.findUniqueOrThrow({ where: { email: PATIENT_EMAIL } });

  for (const item of HISTORIC_APPOINTMENTS) {
    const doctor = await prisma.doctorProfile.findFirstOrThrow({
      where: { user: { email: item.doctorEmail } },
    });
    const specialty = await prisma.specialty.findUniqueOrThrow({ where: { name: item.specialty } });

    const startTime = startOf(item);
    const endTime = new Date(startTime.getTime() + item.durationMinutes * 60 * 1000);
    const videoRoomUrl =
      item.type === ConsultationType.ONLINE ? `https://meet.jit.si/medconnect-${item.id}` : null;

    // Datele (startTime/endTime) se stabilesc la creare și nu se mută la reseed.
    const appointment = await prisma.appointment.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        patientId: patient.id,
        doctorId: doctor.id,
        specialtyId: specialty.id,
        type: item.type,
        status: item.status,
        startTime,
        endTime,
        price: item.price,
        videoRoomUrl,
        cancellationReason: item.cancellationReason ?? null,
      },
      update: {
        status: item.status,
        price: item.price,
        videoRoomUrl,
        cancellationReason: item.cancellationReason ?? null,
      },
    });

    if (item.note) {
      await prisma.consultationNote.upsert({
        where: { appointmentId: appointment.id },
        create: { appointmentId: appointment.id, ...item.note },
        update: { ...item.note },
      });
    }
  }

  return HISTORIC_APPOINTMENTS.length;
}
