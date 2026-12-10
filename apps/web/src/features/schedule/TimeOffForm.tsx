import { useRef, useState } from 'react';
import { DayOfWeek, breakInputSchema, leaveInputSchema } from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { ApiError } from '@/services/api';
import { overlapsTimeOff, type TimeOff, type TimeOffInput } from './timeOffApi';

export const scheduleDays = [
  { value: DayOfWeek.MONDAY, label: 'Luni' }, { value: DayOfWeek.TUESDAY, label: 'Marți' },
  { value: DayOfWeek.WEDNESDAY, label: 'Miercuri' }, { value: DayOfWeek.THURSDAY, label: 'Joi' },
  { value: DayOfWeek.FRIDAY, label: 'Vineri' }, { value: DayOfWeek.SATURDAY, label: 'Sâmbătă' },
  { value: DayOfWeek.SUNDAY, label: 'Duminică' },
];
const emptyValues = { dayOfWeek: DayOfWeek.MONDAY, startTime: '', endTime: '', startDate: '', endDate: '', reason: '' };
const messages: Record<string, string> = {
  'The end time must be after the start time': 'Ora de final trebuie să fie după ora de început.',
  'The end date cannot be before the start date': 'Ultima zi nu poate fi înaintea primei zile.',
  'Date must look like YYYY-MM-DD': 'Introdu o dată calendaristică validă.',
  'Invalid date': 'Introdu o dată calendaristică validă.',
  'The reason can have at most 200 characters': 'Motivul poate avea cel mult 200 de caractere.',
};

export function TimeOffForm({ kind, saved, disabled, onAdd, onEdit }: {
  kind: TimeOffInput['kind']; saved: TimeOff; disabled: boolean;
  onAdd: (input: TimeOffInput) => Promise<unknown>; onEdit: () => void;
}) {
  const [values, setValues] = useState(emptyValues);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const saving = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const update = (name: string, value: string) => {
    setValues((current) => ({ ...current, [name]: value })); setErrors({}); setFailure(null); onEdit();
  };
  const showErrors = (next: Record<string, string>) => {
    setErrors(next);
    form.current?.querySelector<HTMLInputElement>(`[name="${Object.keys(next)[0]}"]`)?.focus();
  };
  const field = (name: 'startTime' | 'endTime' | 'startDate' | 'endDate' | 'reason', label: string, type: 'time' | 'date' | 'text') => {
    const id = `time-off-${kind}-${name}`;
    return <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input id={id} name={name} type={type} required={name !== 'reason'} maxLength={name === 'reason' ? 200 : undefined}
        step={type === 'time' ? 300 : undefined} value={values[name]} onChange={(event) => update(name, event.target.value)}
        aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `${id}-error` : undefined} />
      <ErrorMessage id={`${id}-error`}>{errors[name]}</ErrorMessage>
    </div>;
  };
  return <form ref={form} noValidate aria-label={kind === 'breaks' ? 'Adaugă pauză' : 'Adaugă concediu'} className="space-y-3" onSubmit={async (event) => {
    event.preventDefault();
    if (disabled || saving.current) return;
    setFailure(null);
    const result = kind === 'breaks'
      ? breakInputSchema.transform((data) => ({ kind: 'breaks' as const, data })).safeParse({ dayOfWeek: values.dayOfWeek, startTime: values.startTime, endTime: values.endTime })
      : leaveInputSchema.transform((data) => ({ kind: 'leaves' as const, data })).safeParse({ startDate: values.startDate, endDate: values.endDate, reason: values.reason || null });
    if (!result.success) {
      showErrors(Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], messages[issue.message] ?? issue.message])));
      return;
    }
    if (result.data.kind === 'leaves' && result.data.data.endDate < new Date().toISOString().slice(0, 10)) {
      showErrors({ endDate: 'Concediul nu poate avea ultima zi în trecut.' }); return;
    }
    if (overlapsTimeOff(result.data, saved)) {
      showErrors({ [kind === 'breaks' ? 'endTime' : 'endDate']: kind === 'breaks' ? 'Pauza se suprapune cu o pauză existentă.' : 'Concediul se suprapune cu un concediu existent.' }); return;
    }
    saving.current = true;
    try { await onAdd(result.data); setValues(emptyValues); setErrors({}); }
    catch (error) {
      setFailure(error instanceof ApiError && error.status === 409
        ? 'Intervalul se suprapune cu un interval deja salvat. Verifică lista și încearcă din nou.'
        : 'Intervalul nu a putut fi salvat. Datele sunt păstrate, încearcă din nou.');
    } finally { saving.current = false; }
  }}>
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <legend className="sr-only">{kind === 'breaks' ? 'Pauză săptămânală nouă' : 'Concediu nou'}</legend>
      {kind === 'breaks' ? <>
        <div className="space-y-1.5"><label htmlFor="break-day" className="text-sm font-medium">Ziua pauzei</label>
          <select id="break-day" value={values.dayOfWeek} onChange={(event) => update('dayOfWeek', event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {scheduleDays.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select></div>
        <div className="grid gap-3 sm:grid-cols-2">{field('startTime', 'Început pauză', 'time')}{field('endTime', 'Sfârșit pauză', 'time')}</div>
      </> : <>
        <div className="grid gap-3 sm:grid-cols-2">{field('startDate', 'Prima zi de concediu', 'date')}{field('endDate', 'Ultima zi de concediu', 'date')}</div>
        {field('reason', 'Motivul concediului (opțional)', 'text')}
      </>}
      <Button className="min-h-11 w-full sm:w-auto" type="submit" variant="outline">{kind === 'breaks' ? 'Adaugă pauză' : 'Adaugă concediu'}</Button>
    </fieldset>
    <ErrorMessage>{failure}</ErrorMessage>
  </form>;
}
