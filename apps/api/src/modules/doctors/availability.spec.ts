import { computeSlots, listDates, localToUtc } from './availability';

const monday = '2026-11-16'; // a Monday, winter time (UTC+2)
const longAgo = new Date('2026-01-01T00:00:00Z');

const workDay = [{ dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '10:00', isBreak: false }];

describe('localToUtc', () => {
  it('uses UTC+2 in winter and UTC+3 in summer', () => {
    expect(localToUtc('2026-11-16', 8 * 60).toISOString()).toBe('2026-11-16T06:00:00.000Z');
    expect(localToUtc('2026-07-15', 8 * 60).toISOString()).toBe('2026-07-15T05:00:00.000Z');
  });

  it('works on the day the clock changes (2026-03-29)', () => {
    expect(localToUtc('2026-03-29', 2 * 60).getTime()).toBeLessThan(localToUtc('2026-03-29', 5 * 60).getTime());
    expect(localToUtc('2026-03-29', 8 * 60).toISOString()).toBe('2026-03-29T05:00:00.000Z');
  });
});

describe('listDates', () => {
  it('returns every day between from and to, including both', () => {
    expect(listDates('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });
});

describe('computeSlots', () => {
  it('splits the working interval by the consultation duration', () => {
    const slots = computeSlots({ from: monday, to: monday, durationMinutes: 30, schedule: workDay, appointments: [], now: longAgo });

    expect(slots.map((s) => s.startTime)).toEqual([
      '2026-11-16T06:00:00.000Z',
      '2026-11-16T06:30:00.000Z',
      '2026-11-16T07:00:00.000Z',
      '2026-11-16T07:30:00.000Z',
    ]);
    expect(slots.every((s) => s.status === 'FREE')).toBe(true);
  });

  it('drops the last slot if it does not fit in the interval', () => {
    const slots = computeSlots({ from: monday, to: monday, durationMinutes: 45, schedule: workDay, appointments: [], now: longAgo });

    expect(slots).toHaveLength(2); // 08:00-08:45 and 08:45-09:30, then 09:30-10:15 does not fit
  });

  it('marks the slots that overlap an existing appointment as BUSY', () => {
    const slots = computeSlots({
      from: monday,
      to: monday,
      durationMinutes: 30,
      schedule: workDay,
      appointments: [{ startTime: new Date('2026-11-16T06:30:00Z'), endTime: new Date('2026-11-16T07:00:00Z') }],
      now: longAgo,
    });

    expect(slots.map((s) => s.status)).toEqual(['FREE', 'BUSY', 'FREE', 'FREE']);
  });

  it('does not offer slots that touch a break', () => {
    const schedule = [...workDay, { dayOfWeek: 'MONDAY', startTime: '08:30', endTime: '09:00', isBreak: true }];

    const slots = computeSlots({ from: monday, to: monday, durationMinutes: 30, schedule, appointments: [], now: longAgo });

    expect(slots.map((s) => s.startTime)).toEqual([
      '2026-11-16T06:00:00.000Z',
      '2026-11-16T07:00:00.000Z',
      '2026-11-16T07:30:00.000Z',
    ]);
  });

  it('skips days without a schedule and slots that are already in the past', () => {
    const slots = computeSlots({
      from: '2026-11-15', // Sunday, no schedule
      to: monday,
      durationMinutes: 30,
      schedule: workDay,
      appointments: [],
      now: new Date('2026-11-16T06:45:00Z'),
    });

    expect(slots.map((s) => s.startTime)).toEqual(['2026-11-16T07:00:00.000Z', '2026-11-16T07:30:00.000Z']);
  });

  it('returns no slots at all on a leave day, including the first and the last day', () => {
    const schedule = [
      { dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '09:00', isBreak: false },
      { dayOfWeek: 'TUESDAY', startTime: '08:00', endTime: '09:00', isBreak: false },
      { dayOfWeek: 'WEDNESDAY', startTime: '08:00', endTime: '09:00', isBreak: false },
    ];

    const slots = computeSlots({
      from: monday,
      to: '2026-11-18', // Monday to Wednesday
      durationMinutes: 30,
      schedule,
      appointments: [],
      leaves: [{ startDate: '2026-11-17', endDate: '2026-11-17' }],
      now: longAgo,
    });

    const days = [...new Set(slots.map((s) => s.startTime.slice(0, 10)))];
    expect(days).toEqual(['2026-11-16', '2026-11-18']);
  });

  it('does not offer a slot that touches a break from the break table', () => {
    const schedule = [...workDay, { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '09:30', isBreak: true }];

    const slots = computeSlots({ from: monday, to: monday, durationMinutes: 30, schedule, appointments: [], now: longAgo });

    expect(slots.map((s) => s.startTime)).not.toContain('2026-11-16T07:00:00.000Z');
    expect(slots).toHaveLength(3);
  });

  it('returns nothing when the doctor has no schedule', () => {
    expect(computeSlots({ from: monday, to: monday, durationMinutes: 30, schedule: [], appointments: [], now: longAgo })).toEqual([]);
  });
});
