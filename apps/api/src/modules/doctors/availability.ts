// Pure functions that build the free/busy slots of a doctor. No database here,
// so everything can be tested with plain objects.

export const CLINIC_TIME_ZONE = 'Europe/Bucharest';

export interface ScheduleRow {
  dayOfWeek: string; // MONDAY ... SUNDAY
  startTime: string; // "HH:mm" local time
  endTime: string;
  isBreak: boolean;
}

export interface BusyInterval {
  startTime: Date;
  endTime: Date;
}

export interface LeaveInterval {
  startDate: string; // "YYYY-MM-DD", included
  endDate: string; // included
}

export interface Slot {
  startTime: string; // ISO, UTC
  endTime: string;
  status: 'FREE' | 'BUSY';
}

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

// How many minutes the time zone is ahead of UTC at a given moment (changes with summer time)
function offsetMinutes(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60000);
}

// "2026-11-16" + 480 minutes (08:00 local) -> the real UTC moment
export function localToUtc(date: string, minutesOfDay: number, timeZone = CLINIC_TIME_ZONE): Date {
  const [year, month, day] = date.split('-').map(Number);
  const naive = Date.UTC(year, month - 1, day, 0, minutesOfDay);
  // The offset is computed twice, the second time at the corrected moment, so days with a clock change work too
  const firstGuess = naive - offsetMinutes(new Date(naive), timeZone) * 60000;
  return new Date(naive - offsetMinutes(new Date(firstGuess), timeZone) * 60000);
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && aEnd > bStart;

export function listDates(from: string, to: string): string[] {
  const dates: string[] = [];
  const end = Date.parse(`${to}T00:00:00Z`);
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= end; t += 24 * 60 * 60 * 1000) {
    dates.push(new Date(t).toISOString().slice(0, 10));
  }
  return dates;
}

export function computeSlots(options: {
  from: string;
  to: string;
  durationMinutes: number;
  schedule: ScheduleRow[];
  appointments: BusyInterval[];
  leaves?: LeaveInterval[];
  now?: Date;
  timeZone?: string;
}): Slot[] {
  const { from, to, durationMinutes, schedule, appointments, leaves = [], now = new Date(), timeZone = CLINIC_TIME_ZONE } = options;
  const slots: Slot[] = [];

  for (const date of listDates(from, to)) {
    // A day off: no slots at all, free or busy
    if (leaves.some((leave) => date >= leave.startDate && date <= leave.endDate)) continue;

    const day = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
    const rows = schedule.filter((row) => row.dayOfWeek === day);
    const breaks = rows.filter((row) => row.isBreak);

    for (const work of rows.filter((row) => !row.isBreak)) {
      const workEnd = toMinutes(work.endTime);
      for (let start = toMinutes(work.startTime); start + durationMinutes <= workEnd; start += durationMinutes) {
        const end = start + durationMinutes;
        // A slot that touches a break is not offered at all
        if (breaks.some((b) => overlaps(start, end, toMinutes(b.startTime), toMinutes(b.endTime)))) continue;

        const slotStart = localToUtc(date, start, timeZone);
        const slotEnd = localToUtc(date, end, timeZone);
        if (slotStart.getTime() <= now.getTime()) continue; // already started or in the past

        const busy = appointments.some((a) =>
          overlaps(slotStart.getTime(), slotEnd.getTime(), a.startTime.getTime(), a.endTime.getTime()),
        );
        slots.push({ startTime: slotStart.toISOString(), endTime: slotEnd.toISOString(), status: busy ? 'BUSY' : 'FREE' });
      }
    }
  }

  return slots.sort((a, b) => a.startTime.localeCompare(b.startTime));
}
