import { describe, expect, it } from 'vitest';
import { DayOfWeek } from '@medconnect/shared';
import { hasScheduleExceptionOverlap, scheduleExceptionSchema, sortScheduleExceptions, type ScheduleExceptionInput } from './scheduleExceptions';

const pause: ScheduleExceptionInput = { kind: 'BREAK', dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' };
const leave: ScheduleExceptionInput = { kind: 'LEAVE', startDate: '2027-01-10', endDate: '2027-01-12' };

describe('Schedule exception validation', () => {
  it.each([
    { ...pause, startTime: '' }, { ...pause, endTime: '25:00' },
    { ...pause, startTime: '12:07' }, { ...pause, endTime: '12:00' },
    { ...pause, endTime: '11:00' }, { ...pause, dayOfWeek: 'INVALID' },
    { ...leave, startDate: '' }, { ...leave, startDate: '2027-02-29' },
    { ...leave, startDate: '2027-02-30' }, { ...leave, endDate: '2027-01-09' },
  ])('rejects invalid interval %#', (input) => {
    expect(scheduleExceptionSchema.safeParse(input).success).toBe(false);
  });

  it('accepts a single day, leap day, and valid break', () => {
    for (const input of [pause, { ...leave, endDate: leave.startDate }, { kind: 'LEAVE', startDate: '2028-02-29', endDate: '2028-02-29' }]) {
      expect(scheduleExceptionSchema.safeParse(input).success).toBe(true);
    }
  });

  it('rejects overlapping breaks but allows adjacent times and other weekdays', () => {
    const saved = [{ ...pause, id: 'break' }];
    expect(hasScheduleExceptionOverlap({ ...pause, startTime: '12:30' }, saved)).toBe(true);
    expect(hasScheduleExceptionOverlap({ ...pause, startTime: '11:00', endTime: '14:00' }, saved)).toBe(true);
    expect(hasScheduleExceptionOverlap({ ...pause, startTime: '13:00', endTime: '14:00' }, saved)).toBe(false);
    expect(hasScheduleExceptionOverlap({ ...pause, dayOfWeek: DayOfWeek.TUESDAY }, saved)).toBe(false);
  });

  it('treats leave dates as inclusive and allows leave alongside recurring breaks', () => {
    const saved = [{ ...leave, id: 'leave' }];
    expect(hasScheduleExceptionOverlap({ ...leave, startDate: '2027-01-12', endDate: '2027-01-13' }, saved)).toBe(true);
    expect(hasScheduleExceptionOverlap({ ...leave, startDate: '2027-01-13', endDate: '2027-01-13' }, saved)).toBe(false);
    expect(hasScheduleExceptionOverlap(pause, saved)).toBe(false);
  });

  it('sorts breaks by weekday and time, and leave by date, without mutating storage', () => {
    const items = [
      { ...leave, id: 'leave-later' }, { ...pause, dayOfWeek: DayOfWeek.TUESDAY, id: 'tuesday' },
      { ...pause, id: 'monday-later' }, { ...pause, startTime: '08:00', id: 'monday-first' },
      { ...leave, startDate: '2027-01-01', endDate: '2027-01-02', id: 'leave-first' },
    ];
    expect(sortScheduleExceptions(items).map(({ id }) => id)).toEqual(['monday-first', 'monday-later', 'tuesday', 'leave-first', 'leave-later']);
    expect(items[0].id).toBe('leave-later');
  });
});
