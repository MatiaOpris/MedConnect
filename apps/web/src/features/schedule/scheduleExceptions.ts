import { z } from 'zod';
import { DayOfWeek } from '@medconnect/shared';

export const scheduleDays = [
  { value: DayOfWeek.MONDAY, label: 'Luni' },
  { value: DayOfWeek.TUESDAY, label: 'Marți' },
  { value: DayOfWeek.WEDNESDAY, label: 'Miercuri' },
  { value: DayOfWeek.THURSDAY, label: 'Joi' },
  { value: DayOfWeek.FRIDAY, label: 'Vineri' },
  { value: DayOfWeek.SATURDAY, label: 'Sâmbătă' },
  { value: DayOfWeek.SUNDAY, label: 'Duminică' },
];

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Introdu o oră validă (HH:mm).')
  .refine((value) => Number(value.slice(3)) % 5 === 0, 'Minutele trebuie să fie multiplu de 5.');
const date = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Introdu o dată calendaristică validă.');

export const scheduleExceptionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('BREAK'), dayOfWeek: z.nativeEnum(DayOfWeek), startTime: time, endTime: time }).strict(),
  z.object({ kind: z.literal('LEAVE'), startDate: date, endDate: date }).strict(),
]).superRefine((value, ctx) => {
  if (value.kind === 'BREAK' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.startTime)
    && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.endTime) && value.endTime <= value.startTime) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endTime'], message: 'Ora de final trebuie să fie după ora de început.' });
  }
  if (value.kind === 'LEAVE' && value.endDate < value.startDate) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'Ultima zi nu poate fi înaintea primei zile.' });
  }
});

export type ScheduleExceptionInput = z.infer<typeof scheduleExceptionSchema>;
export type ScheduleException = ScheduleExceptionInput & { id: string };

export function hasScheduleExceptionOverlap(input: ScheduleExceptionInput, items: ScheduleException[]) {
  return items.some((item) => {
    if (input.kind === 'BREAK' && item.kind === 'BREAK') {
      return input.dayOfWeek === item.dayOfWeek && input.startTime < item.endTime && input.endTime > item.startTime;
    }
    if (input.kind === 'LEAVE' && item.kind === 'LEAVE') {
      return input.startDate <= item.endDate && input.endDate >= item.startDate;
    }
    return false;
  });
}

export function sortScheduleExceptions(items: ScheduleException[]) {
  return [...items].sort((a, b) => {
    if (a.kind === 'BREAK' && b.kind === 'BREAK') {
      return scheduleDays.findIndex(({ value }) => value === a.dayOfWeek) - scheduleDays.findIndex(({ value }) => value === b.dayOfWeek)
        || a.startTime.localeCompare(b.startTime);
    }
    if (a.kind === 'LEAVE' && b.kind === 'LEAVE') return a.startDate.localeCompare(b.startDate);
    return a.kind === 'BREAK' ? -1 : 1;
  });
}

const formatDate = (value: string) => new Intl.DateTimeFormat('ro-RO', { timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

export function describeException(item: ScheduleExceptionInput) {
  return item.kind === 'BREAK'
    ? `${scheduleDays.find(({ value }) => value === item.dayOfWeek)?.label}, ${item.startTime}–${item.endTime}`
    : `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`;
}
