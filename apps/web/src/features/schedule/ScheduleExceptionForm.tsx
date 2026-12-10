import { useRef, useState } from 'react';
import { DayOfWeek } from '@medconnect/shared';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { hasScheduleExceptionOverlap, scheduleDays, scheduleExceptionSchema, type ScheduleException, type ScheduleExceptionInput } from './scheduleExceptions';

function emptyInput(kind: ScheduleExceptionInput['kind']): ScheduleExceptionInput {
  return kind === 'BREAK'
    ? { kind, dayOfWeek: DayOfWeek.MONDAY, startTime: '', endTime: '' }
    : { kind, startDate: '', endDate: '' };
}

export function ScheduleExceptionForm({ kind, items, disabled, onAdd, onEdit }: {
  kind: ScheduleExceptionInput['kind'];
  items: ScheduleException[];
  disabled: boolean;
  onAdd: (input: ScheduleExceptionInput) => Promise<unknown>;
  onEdit: () => void;
}) {
  const [input, setInput] = useState(() => emptyInput(kind));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const submitting = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  const update = (name: string, value: string) => {
    setInput((current) => ({ ...current, [name]: value }));
    setErrors({});
    setSaveError(null);
    onEdit();
  };
  const field = (name: string, label: string, type: 'date' | 'time', value: string) => {
    const id = `exception-${kind}-${name}`;
    return <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input id={id} name={name} type={type} required step={type === 'time' ? 300 : undefined} value={value}
        onChange={(event) => update(name, event.target.value)} aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `${id}-error` : undefined} />
      <ErrorMessage id={`${id}-error`}>{errors[name]}</ErrorMessage>
    </div>;
  };
  const showErrors = (messages: Record<string, string>) => {
    setErrors(messages);
    form.current?.querySelector<HTMLInputElement>(`[name="${Object.keys(messages)[0]}"]`)?.focus();
  };

  return <form ref={form} noValidate aria-label={kind === 'BREAK' ? 'Adaugă pauză' : 'Adaugă concediu'} className="space-y-3"
    onSubmit={async (event) => {
      event.preventDefault();
      if (disabled || submitting.current) return;
      setSaveError(null);
      const parsed = scheduleExceptionSchema.safeParse(input);
      if (!parsed.success) {
        showErrors(Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message])));
        return;
      }
      if (hasScheduleExceptionOverlap(parsed.data, items)) {
        showErrors({ [kind === 'BREAK' ? 'endTime' : 'endDate']: kind === 'BREAK'
          ? 'Pauza se suprapune cu o pauză existentă.' : 'Concediul se suprapune cu un concediu existent.' });
        return;
      }
      submitting.current = true;
      try {
        await onAdd(parsed.data);
        setInput(emptyInput(kind));
        setErrors({});
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : 'Intervalul nu a putut fi adăugat. Încearcă din nou.');
      } finally {
        submitting.current = false;
      }
    }}>
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <legend className="sr-only">{kind === 'BREAK' ? 'Pauză săptămânală nouă' : 'Concediu nou'}</legend>
      {input.kind === 'BREAK' && <div className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor="break-day" className="text-sm font-medium">Ziua pauzei</label>
          <select id="break-day" value={input.dayOfWeek} onChange={(event) => update('dayOfWeek', event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {scheduleDays.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('startTime', 'Început pauză', 'time', input.startTime)}
          {field('endTime', 'Sfârșit pauză', 'time', input.endTime)}
        </div>
      </div>}
      {input.kind === 'LEAVE' && <div className="grid gap-3 sm:grid-cols-2">
        {field('startDate', 'Prima zi de concediu', 'date', input.startDate)}
        {field('endDate', 'Ultima zi de concediu', 'date', input.endDate)}
      </div>}
      <Button type="submit" variant="outline"><Plus aria-hidden="true" />{kind === 'BREAK' ? 'Adaugă pauză' : 'Adaugă concediu'}</Button>
    </fieldset>
    <ErrorMessage>{saveError}</ErrorMessage>
  </form>;
}
