import { DayOfWeek, updateWeeklyScheduleSchema } from '@medconnect/shared';

const slot = (startTime: string, endTime: string, dayOfWeek = DayOfWeek.MONDAY, extra = {}) => ({
  dayOfWeek,
  startTime,
  endTime,
  ...extra,
});

const messages = (slots: unknown[]) => {
  const result = updateWeeklyScheduleSchema.safeParse({ slots });
  return result.success ? null : result.error.issues.map((i) => i.message);
};

describe('updateWeeklyScheduleSchema', () => {
  it('acceptă mai multe intervale pe zi', () => {
    expect(messages([slot('08:00', '12:00'), slot('14:00', '18:00')])).toBeNull();
  });

  it('acceptă program gol', () => {
    expect(messages([])).toBeNull();
  });

  it('acceptă intervale adiacente', () => {
    expect(messages([slot('12:00', '14:00'), slot('14:00', '16:00')])).toBeNull();
  });

  it('acceptă suprapunere de ore în zile diferite', () => {
    expect(messages([slot('08:00', '12:00'), slot('08:00', '12:00', DayOfWeek.TUESDAY)])).toBeNull();
  });

  it('respinge final egal cu începutul', () => {
    expect(messages([slot('09:00', '09:00')])).toEqual(['Ora de final trebuie să fie după ora de început']);
  });

  it('respinge final înainte de început (fără intervale peste miezul nopții)', () => {
    expect(messages([slot('22:00', '02:00')])).toEqual(['Ora de final trebuie să fie după ora de început']);
  });

  it('respinge suprapuneri în aceeași zi, indiferent de ordinea din listă', () => {
    expect(messages([slot('10:00', '14:00'), slot('08:00', '11:00')])).toEqual([
      'Intervalele din aceeași zi nu se pot suprapune',
    ]);
  });

  it('respinge un interval conținut în altul', () => {
    expect(messages([slot('08:00', '18:00'), slot('10:00', '11:00')])).toEqual([
      'Intervalele din aceeași zi nu se pot suprapune',
    ]);
  });

  it('acceptă minute multiplu de 5 și respinge restul', () => {
    expect(messages([slot('09:05', '09:55')])).toBeNull();
    expect(messages([slot('09:07', '10:00')])).toEqual(['Minutele trebuie să fie multiplu de 5']);
  });

  it('respinge format invalid fără mesaje duplicate de granularitate', () => {
    expect(messages([slot('9:00', '10:00')])).toEqual(['Format oră invalid (HH:mm)']);
    expect(messages([slot('08:00', '24:00')])).toEqual(['Format oră invalid (HH:mm)']);
  });

  it('respinge zi invalidă', () => {
    expect(messages([slot('08:00', '12:00', 'LUNI' as DayOfWeek)])).toEqual(['Zi a săptămânii invalidă']);
  });

  it('respinge isBreak: true, dar acceptă isBreak: false', () => {
    expect(messages([slot('08:00', '12:00', DayOfWeek.MONDAY, { isBreak: true })])).toEqual([
      'Pauzele nu sunt suportate în programul săptămânal',
    ]);
    expect(messages([slot('08:00', '12:00', DayOfWeek.MONDAY, { isBreak: false })])).toBeNull();
  });

  it('erorile indică slotul vizat prin cale', () => {
    const paths = (slots: unknown[]) => {
      const result = updateWeeklyScheduleSchema.safeParse({ slots });
      return result.success ? null : result.error.issues.map((i) => i.path.join('.'));
    };

    expect(paths([slot('08:00', '12:00'), slot('13:00', '12:00')])).toEqual(['slots.1.endTime']);
    expect(paths([slot('10:00', '14:00'), slot('08:00', '11:00')])).toEqual(['slots.0']);
    expect(paths([slot('08:00', '12:00'), slot('13:07', '14:00')])).toEqual(['slots.1.startTime']);
  });
});
