import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { DayOfWeek, updateWeeklyScheduleSchema, type UpdateWeeklyScheduleInput, type WeeklyScheduleSlot } from '@medconnect/shared';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { useAuth } from '../auth/context/AuthContext';
import { scheduleApi } from './scheduleApi';
import { TimeOffPanel } from './TimeOffPanel';

const days = [
  { value: DayOfWeek.MONDAY, label: 'Luni' },
  { value: DayOfWeek.TUESDAY, label: 'Marți' },
  { value: DayOfWeek.WEDNESDAY, label: 'Miercuri' },
  { value: DayOfWeek.THURSDAY, label: 'Joi' },
  { value: DayOfWeek.FRIDAY, label: 'Vineri' },
  { value: DayOfWeek.SATURDAY, label: 'Sâmbătă' },
  { value: DayOfWeek.SUNDAY, label: 'Duminică' },
];

function formValues(slots: WeeklyScheduleSlot[]): UpdateWeeklyScheduleInput {
  return { slots: slots.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })) };
}

function ScheduleForm({ slots, token }: { slots: WeeklyScheduleSlot[]; token: string | null }) {
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const { register, handleSubmit, reset, control, trigger, formState: { errors, isSubmitting, isSubmitted } } = useForm<UpdateWeeklyScheduleInput>({
    resolver: zodResolver(updateWeeklyScheduleSchema),
    defaultValues: formValues(slots),
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'slots' });

  async function save(data: UpdateWeeklyScheduleInput) {
    setFeedback(null);
    try {
      const saved = await scheduleApi.update(data, token);
      reset(formValues(saved));
      setFeedback({ type: 'success', message: 'Programul de lucru a fost salvat.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Programul nu a putut fi salvat. Încearcă din nou.' });
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="space-y-6"
      onChange={() => {
        setFeedback(null);
        // A change can resolve errors on another interval in the same day.
        if (isSubmitted) void trigger('slots');
      }}>
      <p id="schedule-help" className="text-sm text-muted-foreground">
        Orele sunt locale, în fusul Europe/Bucharest, în pași de 5 minute. Pentru o pauză, adaugă intervale separate.
        Zilele fără intervale sunt zile libere.
      </p>
      <fieldset disabled={isSubmitting} className="space-y-4" aria-describedby="schedule-help">
        <legend className="sr-only">Zile și ore de lucru</legend>
        {days.map(({ value, label }) => {
          const intervals = fields.map((field, index) => ({ field, index })).filter(({ field }) => field.dayOfWeek === value);
          return (
            <fieldset key={value} className="min-w-0 rounded-xl border border-border p-4">
              <legend className="px-2 text-base font-semibold">{label}</legend>
              <div className="space-y-4">
                {intervals.length === 0 && <p className="text-sm text-muted-foreground">Zi liberă</p>}
                {intervals.map(({ field, index }, dayIndex) => {
                  const rowError = errors.slots?.[index];
                  const intervalError = rowError?.root?.message ?? rowError?.message;
                  const intervalErrorId = `schedule-${field.id}-error`;
                  return (
                    <div key={field.id} className="space-y-2">
                      <div className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]">
                        {(['startTime', 'endTime'] as const).map((name) => {
                          const id = `schedule-${field.id}-${name}`;
                          const error = rowError?.[name]?.message;
                          const description = [error && `${id}-error`, intervalError && intervalErrorId].filter(Boolean).join(' ');
                          return (
                            <div key={name} className="min-w-0 space-y-1.5">
                              <label htmlFor={id} className="text-sm font-medium">
                                {name === 'startTime' ? 'De la' : 'Până la'}
                                <span className="sr-only"> — {label}, intervalul {dayIndex + 1}</span>
                              </label>
                              <Input id={id} type="time" step={300} required
                                aria-invalid={!!error || !!intervalError} aria-describedby={description || undefined}
                                {...register(`slots.${index}.${name}`)} />
                              <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>
                            </div>
                          );
                        })}
                        <Button variant="ghost" className="sm:mt-7" aria-label={`Șterge intervalul ${dayIndex + 1} — ${label}`}
                          onClick={() => { remove(index); setFeedback(null); }}>
                          <Trash2 aria-hidden="true" /> Șterge
                        </Button>
                      </div>
                      <ErrorMessage id={intervalErrorId}>{intervalError}</ErrorMessage>
                    </div>
                  );
                })}
                <Button variant="outline" size="sm" aria-label={`Adaugă interval — ${label}`}
                  onClick={() => { append({ dayOfWeek: value, startTime: '', endTime: '' }, { shouldFocus: false }); setFeedback(null); }}>
                  <Plus aria-hidden="true" /> Adaugă interval
                </Button>
              </div>
            </fieldset>
          );
        })}
      </fieldset>
      {errors.slots && <ErrorMessage>Verifică intervalele marcate înainte de salvare.</ErrorMessage>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" isLoading={isSubmitting}>{isSubmitting ? 'Se salvează…' : 'Salvează programul'}</Button>
        {feedback?.type === 'success' && <p role="status" className="text-sm text-primary">{feedback.message}</p>}
        {feedback?.type === 'error' && <ErrorMessage>{feedback.message}</ErrorMessage>}
      </div>
    </form>
  );
}

export function WeeklySchedulePage() {
  const { user, token } = useAuth();
  const isDoctor = user?.role === 'doctor';
  const schedule = useQuery({
    queryKey: ['weekly-schedule', user?.id],
    queryFn: () => scheduleApi.get(token),
    enabled: isDoctor,
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  return (
    <Card className="mx-auto my-10 max-w-3xl">
      <CardHeader>
        <h1 className="text-2xl font-semibold">Program de lucru</h1>
        <p className="text-sm text-muted-foreground">Setează zilele și orele în care poți primi consultații.</p>
      </CardHeader>
      <CardContent className="space-y-8">
        {!user && <p><Link to="/login" className="text-primary underline">Autentifică-te</Link> cu un cont de medic pentru a edita programul.</p>}
        {user && !isDoctor && <ErrorMessage>Programul de lucru poate fi editat doar de medici.</ErrorMessage>}
        {isDoctor && schedule.isPending && <p role="status">Se încarcă programul…</p>}
        {isDoctor && schedule.isError && (
          <div className="space-y-3">
            <ErrorMessage>Programul nu a putut fi încărcat. Verifică sesiunea și încearcă din nou.</ErrorMessage>
            <Button variant="outline" disabled={schedule.isFetching} onClick={() => void schedule.refetch()}>Reîncearcă</Button>
          </div>
        )}
        {isDoctor && schedule.isSuccess && <ScheduleForm key={`work-${user.id}`} slots={schedule.data} token={token} />}
        {isDoctor && <TimeOffPanel key={`time-off-${user.id}`} userId={user.id} token={token} />}
      </CardContent>
    </Card>
  );
}
