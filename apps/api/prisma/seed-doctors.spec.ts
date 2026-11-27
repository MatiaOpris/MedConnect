import { ConsultationType, DayOfWeek, DoctorApprovalStatus } from '@prisma/client';
import { updateWeeklyScheduleSchema } from '@medconnect/shared';
import { computeSlots } from '../src/modules/doctors/availability';
import { profileFee, SEED_DOCTORS, SeedDoctor, validateSeedDoctors } from './seed-doctors';

const SPECIALTIES = [
  'Cardiologie',
  'Dermatologie',
  'Neurologie',
  'Pediatrie',
  'Medicină Generală',
  'Oftalmologie',
  'Psihiatrie',
  'Ortopedie',
];

const approved = SEED_DOCTORS.filter((d) => d.status === DoctorApprovalStatus.APPROVED);
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const popescu = SEED_DOCTORS.find((d) => d.email === 'dr.popescu@medconnect.local')!;
const specialtyIds = Object.fromEntries(SPECIALTIES.map((name, i) => [name, `id-${i}`]));

describe('seed medici (#123)', () => {
  it('are emailuri unice', () => {
    const emails = SEED_DOCTORS.map((d) => d.email);
    expect(new Set(emails).size).toBe(emails.length);
  });

  it('are telefoane unice', () => {
    const phones = SEED_DOCTORS.map((d) => d.phoneNumber);
    expect(new Set(phones).size).toBe(phones.length);
  });

  it('fiecare medic aprobat are tipuri de consultație și program', () => {
    expect(approved.length).toBeGreaterThanOrEqual(10);
    approved.forEach((d) => {
      expect(d.consultationTypes.length).toBeGreaterThan(0);
      expect(d.schedule.length).toBeGreaterThan(0);
    });
  });

  it('profileFee aruncă o eroare clară când medicul nu are tipuri de consultație', () => {
    expect(() => profileFee({ email: 'x@test.invalid', consultationTypes: [] })).toThrow('x@test.invalid');
  });

  it('consultationFee = prețul IN_PERSON sau, dacă nu există, ONLINE', () => {
    SEED_DOCTORS.forEach((d) => {
      const inPerson = d.consultationTypes.find((t) => t.type === ConsultationType.IN_PERSON);
      const online = d.consultationTypes.find((t) => t.type === ConsultationType.ONLINE);
      expect(profileFee(d)).toBe((inPerson ?? online)!.price);
    });
  });

  it('programul trece de schema PUT și nimeni nu lucrează duminica', () => {
    SEED_DOCTORS.forEach((d) => {
      expect(updateWeeklyScheduleSchema.safeParse({ slots: d.schedule }).success).toBe(true);
      expect(d.schedule.some((s) => s.dayOfWeek === DayOfWeek.SUNDAY)).toBe(false);
    });
  });

  it('durata intervalelor se împarte exact la durata consultațiilor (excepție: Popescu IN_PERSON)', () => {
    approved.forEach((d) => {
      d.consultationTypes.forEach((t) => {
        if (d === popescu && t.type === ConsultationType.IN_PERSON) return;
        d.schedule.forEach((s) => {
          const length = toMinutes(s.endTime) - toMinutes(s.startTime);
          expect({ d: d.email, rest: length % t.durationMinutes }).toEqual({ d: d.email, rest: 0 });
        });
      });
    });
  });

  it('fiecare specialitate are cel puțin un medic aprobat', () => {
    SPECIALTIES.forEach((name) => {
      expect(approved.some((d) => d.specialties.includes(name))).toBe(true);
    });
  });

  it('are cel puțin doi cardiologi aprobați în București și un medic cu două specialități', () => {
    const cardio = approved.filter((d) => d.specialties.includes('Cardiologie') && d.city === 'București');
    expect(cardio.length).toBeGreaterThanOrEqual(2);
    expect(SEED_DOCTORS.some((d) => d.specialties.length >= 2)).toBe(true);
  });

  it('computeSlots dă sloturi libere pe o săptămână pentru fiecare medic și tip de consultație', () => {
    const now = new Date('2026-11-16T00:00:00Z');
    approved.forEach((d) => {
      d.consultationTypes.forEach((t) => {
        const slots = computeSlots({
          from: '2026-11-16',
          to: '2026-11-22',
          durationMinutes: t.durationMinutes,
          schedule: d.schedule.map((s) => ({ ...s, isBreak: false })),
          appointments: [],
          now,
        });
        expect(slots.filter((s) => s.status === 'FREE').length).toBeGreaterThan(0);
      });
    });
  });

  it('Popescu corespunde scriptului de demo', () => {
    expect(popescu.city).toBe('București');
    expect(popescu.clinicName).toBe('CardioMed Center');
    expect(popescu.specialties).toEqual(['Cardiologie']);
    expect(popescu.consultationTypes).toEqual([
      { type: ConsultationType.IN_PERSON, durationMinutes: 45, price: 250 },
      { type: ConsultationType.ONLINE, durationMinutes: 30, price: 200 },
    ]);
    const days = [DayOfWeek.MONDAY, DayOfWeek.TUESDAY, DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY, DayOfWeek.FRIDAY];
    expect(popescu.schedule).toEqual(days.map((dayOfWeek) => ({ dayOfWeek, startTime: '09:00', endTime: '17:00' })));

    // Luni 2026-11-16, 10:00-10:30 online (ora României = 08:00-08:30 UTC) trebuie să fie liber
    const slots = computeSlots({
      from: '2026-11-16',
      to: '2026-11-16',
      durationMinutes: 30,
      schedule: popescu.schedule.map((s) => ({ ...s, isBreak: false })),
      appointments: [],
      now: new Date('2026-11-15T12:00:00Z'),
    });
    expect(slots).toContainEqual({
      startTime: '2026-11-16T08:00:00.000Z',
      endTime: '2026-11-16T08:30:00.000Z',
      status: 'FREE',
    });
  });

  it('Vasilescu este PENDING, iar ceilalți medici sunt aprobați', () => {
    const pending = SEED_DOCTORS.filter((d) => d.status === DoctorApprovalStatus.PENDING);
    expect(pending.map((d) => d.email)).toEqual(['dr.vasilescu@medconnect.local']);
  });

  it('medicii în așteptare nu au program, deci nu pot fi programați', () => {
    SEED_DOCTORS.filter((d) => d.status !== DoctorApprovalStatus.APPROVED).forEach((d) => {
      expect(d.schedule).toEqual([]);
    });
  });
});

describe('validateSeedDoctors', () => {
  const base: SeedDoctor = { ...popescu, email: 'a@test.invalid' };

  it('acceptă lista reală de medici', () => {
    expect(() => validateSeedDoctors(SEED_DOCTORS, specialtyIds)).not.toThrow();
  });

  it('raportează toate problemele odată, înainte de orice scriere', () => {
    const doctors: SeedDoctor[] = [
      base,
      { ...base },
      { ...base, email: 'b@test.invalid', specialties: ['Cardiologie', 'Inexistentă'] },
      { ...base, email: 'c@test.invalid', consultationTypes: [] },
      { ...base, email: 'd@test.invalid', consultationTypes: [popescu.consultationTypes[0], popescu.consultationTypes[0]] },
      { ...base, email: 'e@test.invalid', specialties: [] },
    ];

    let message = '';
    try {
      validateSeedDoctors(doctors, specialtyIds);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain('a@test.invalid: email duplicat');
    expect(message).toContain('b@test.invalid: specialitate inexistentă „Inexistentă"');
    expect(message).toContain('c@test.invalid: niciun tip de consultație');
    expect(message).toContain('d@test.invalid: tip de consultație duplicat');
    expect(message).toContain('e@test.invalid: nicio specialitate');
  });
});
