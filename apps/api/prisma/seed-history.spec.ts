import { AppointmentStatus, ConsultationType } from '@prisma/client';
import { SEED_DOCTORS } from './seed-doctors';
import { HISTORIC_APPOINTMENTS, startOf } from './seed-history';

// Ziua rulării simulată: o dată fixă, ca testul să fie determinist.
const NOW = new Date('2026-11-11T12:00:00Z');

describe('seed istoric (#125, #126)', () => {
  it('are ID-uri unice (condiția de idempotență a upsert-ului)', () => {
    const ids = HISTORIC_APPOINTMENTS.map((a) => a.id);

    expect(new Set(ids).size).toBe(ids.length);
    ids.forEach((id) => expect(id).toMatch(/^[0-9a-f-]{36}$/));
  });

  it('toate programările sunt în trecut', () => {
    HISTORIC_APPOINTMENTS.forEach((a) => {
      expect(startOf(a, NOW).getTime()).toBeLessThan(NOW.getTime());
    });
  });

  it('toate programările cad în zile lucrătoare', () => {
    HISTORIC_APPOINTMENTS.forEach((a) => {
      const day = startOf(a, NOW).getUTCDay();
      expect(day).toBeGreaterThanOrEqual(1);
      expect(day).toBeLessThanOrEqual(5);
    });
  });

  it('nu există suprapuneri pentru același medic (altfel constrângerea GiST ar bloca seed-ul)', () => {
    const byDoctor = new Map<string, Array<[number, number]>>();
    HISTORIC_APPOINTMENTS.forEach((a) => {
      const start = startOf(a, NOW).getTime();
      const range: [number, number] = [start, start + a.durationMinutes * 60 * 1000];
      byDoctor.set(a.doctorEmail, [...(byDoctor.get(a.doctorEmail) ?? []), range]);
    });

    byDoctor.forEach((ranges) => {
      const sorted = [...ranges].sort((x, y) => x[0] - y[0]);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i][0]).toBeGreaterThanOrEqual(sorted[i - 1][1]);
      }
    });
  });

  it('programările finalizate au notiță cu diagnostic, recomandări și rezumat', () => {
    const completed = HISTORIC_APPOINTMENTS.filter((a) => a.status === AppointmentStatus.COMPLETED);

    expect(completed.length).toBeGreaterThanOrEqual(3);
    completed.forEach((a) => {
      expect(a.note).toBeDefined();
      expect(a.note!.diagnosis.length).toBeGreaterThan(2);
      // aceeași regulă ca în consultationNoteSchema: recomandările au minim 5 caractere
      expect(a.note!.recommendations.length).toBeGreaterThanOrEqual(5);
      expect(a.note!.aiSummary.length).toBeGreaterThan(0);
    });
  });

  it('cele anulate au motiv și nu au notiță; doar cele online au cameră video', () => {
    HISTORIC_APPOINTMENTS.filter((a) => a.status === AppointmentStatus.CANCELLED).forEach((a) => {
      expect(a.cancellationReason).toBeTruthy();
      expect(a.note).toBeUndefined();
    });
    expect(HISTORIC_APPOINTMENTS.some((a) => a.type === ConsultationType.ONLINE)).toBe(true);
  });

  it('acoperă ambii medici aprobați din seed', () => {
    const doctors = new Set(HISTORIC_APPOINTMENTS.map((a) => a.doctorEmail));

    expect(doctors).toEqual(new Set(['dr.popescu@medconnect.local', 'dr.ionescu@medconnect.local']));
  });

  it('fiecare programare aparține unui medic din seed, cu specialitate și tip de consultație oferite', () => {
    // Durata și prețul pot rămâne cele vechi (istoricul nu se aliniază la tarifele noi, #123).
    HISTORIC_APPOINTMENTS.forEach((a) => {
      const doctor = SEED_DOCTORS.find((d) => d.email === a.doctorEmail);
      expect(doctor).toBeDefined();
      expect(doctor!.specialties).toContain(a.specialty);
      expect(doctor!.consultationTypes.map((t) => t.type)).toContain(a.type);
    });
  });
});
