// Pure check: does an appointment fit in the weekly schedule of the doctor?
// The schedule rows are local clinic times, the appointment times are real UTC moments.
import { CLINIC_TIME_ZONE, localToUtc, ScheduleRow } from '../doctors/availability';

const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

// The local calendar date ("YYYY-MM-DD") of a moment in the given time zone
function localDate(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

// True when [start, end) lies fully inside one working row of that local day and touches no break.
// A doctor without any schedule rows is not restricted (older data has no schedule).
export function fitsWeeklySchedule(
  start: Date,
  end: Date,
  schedule: ScheduleRow[],
  timeZone = CLINIC_TIME_ZONE,
): boolean {
  if (schedule.length === 0) return true;

  const date = localDate(start, timeZone);
  const day = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const rows = schedule.filter((row) => row.dayOfWeek === day);
  const at = (time: string) => localToUtc(date, toMinutes(time), timeZone).getTime();
  const s = start.getTime();
  const e = end.getTime();

  const insideWork = rows.some((row) => !row.isBreak && at(row.startTime) <= s && e <= at(row.endTime));
  const touchesBreak = rows.some((row) => row.isBreak && s < at(row.endTime) && e > at(row.startTime));
  return insideWork && !touchesBreak;
}
