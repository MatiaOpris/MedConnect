import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { TimeOffForm, scheduleDays } from './TimeOffForm';
import { timeOffApi, type TimeOff, type TimeOffInput } from './timeOffApi';

function DeleteInterval({ label, disabled, onDelete }: { label: string; disabled: boolean; onDelete: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const deleting = useRef(false);
  const cancel = () => { setOpen(false); setFailure(false); trigger.current?.focus(); };
  return <>
    <Button ref={trigger} variant="ghost" disabled={disabled} aria-label={`Șterge — ${label}`} onClick={() => setOpen(true)}><Trash2 aria-hidden="true" />Șterge</Button>
    {open && <div role="group" aria-label={`Confirmare ștergere — ${label}`} className="w-full space-y-3 border-t border-border pt-3"
      onKeyDown={(event) => { if (event.key === 'Escape' && !disabled) cancel(); }}>
      <p className="text-sm">Sigur vrei să ștergi acest interval?</p>
      <div className="flex flex-wrap gap-3">
        <Button autoFocus variant="outline" disabled={disabled} onClick={cancel}>Păstrează</Button>
        <Button variant="destructive" disabled={disabled} onClick={async () => {
          if (disabled || deleting.current) return;
          deleting.current = true; setFailure(false);
          try { await onDelete(); } catch { setFailure(true); } finally { deleting.current = false; }
        }}>Confirmă ștergerea</Button>
      </div>
      {failure && <ErrorMessage>Intervalul nu a putut fi șters. Încearcă din nou.</ErrorMessage>}
    </div>}
  </>;
}
const formatDate = (date: string) => new Intl.DateTimeFormat('ro-RO', { timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export function TimeOffPanel({ userId, token }: { userId: string; token: string | null }) {
  const client = useQueryClient();
  const key = ['doctor-time-off', userId];
  const [feedback, setFeedback] = useState<string | null>(null);
  const query = useQuery({ queryKey: key, queryFn: () => timeOffApi.list(token), retry: false, gcTime: 0, refetchOnWindowFocus: false });
  const onMutate = async () => { setFeedback(null); await client.cancelQueries({ queryKey: key }); };
  const add = useMutation({
    mutationFn: (input: TimeOffInput) => timeOffApi.create(input, token), onMutate, retry: false,
    onSuccess: (saved) => {
      client.setQueryData<TimeOff>(key, (items) => items && (saved.kind === 'breaks'
        ? { ...items, breaks: [...items.breaks, saved.item] } : { ...items, leaves: [...items.leaves, saved.item] }));
      setFeedback(saved.kind === 'breaks' ? 'Pauza a fost adăugată.' : 'Concediul a fost adăugat.');
      void client.invalidateQueries({ queryKey: ['doctor-availability'] });
    },
  });
  const remove = useMutation({
    mutationFn: ({ kind, id }: { kind: TimeOffInput['kind']; id: string }) => timeOffApi.remove(kind, id, token), onMutate, retry: false,
    onSuccess: (_, { kind, id }) => {
      client.setQueryData<TimeOff>(key, (items) => items && { ...items, [kind]: items[kind].filter((item) => item.id !== id) });
      setFeedback('Intervalul a fost șters.');
      void client.invalidateQueries({ queryKey: ['doctor-availability'] });
    },
  });
  const disabled = add.isPending || remove.isPending;
  return <section aria-labelledby="time-off-title" className="space-y-6 border-t border-border pt-6">
    <h2 id="time-off-title" className="text-xl font-semibold">Pauze și concedii</h2>
    {query.isPending && <p role="status">Se încarcă pauzele și concediile…</p>}
    {query.isError && <div className="space-y-3"><ErrorMessage>Pauzele și concediile nu au putut fi încărcate.</ErrorMessage>
      <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Reîncarcă pauzele și concediile</Button></div>}
    {feedback && <p role="status" className="text-sm text-primary">{feedback}</p>}
    {query.isSuccess && (['breaks', 'leaves'] as const).map((kind) => {
      const entries = kind === 'breaks'
        ? [...query.data.breaks].sort((a, b) => scheduleDays.findIndex(({ value }) => value === a.dayOfWeek) - scheduleDays.findIndex(({ value }) => value === b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
          .map((item) => ({ id: item.id, label: `${scheduleDays.find(({ value }) => value === item.dayOfWeek)?.label}, ${item.startTime}–${item.endTime}`, reason: null }))
        : [...query.data.leaves].sort((a, b) => a.startDate.localeCompare(b.startDate))
          .map((item) => ({ id: item.id, label: `${formatDate(item.startDate)} – ${formatDate(item.endDate)}`, reason: item.reason }));
      return <section key={kind} aria-label={kind === 'breaks' ? 'Pauze săptămânale' : 'Zile de concediu'} className="space-y-4">
        <div className="space-y-1"><h3 className="font-semibold">{kind === 'breaks' ? 'Pauze săptămânale' : 'Zile de concediu'}</h3>
          <p className="text-sm text-muted-foreground">{kind === 'breaks'
            ? 'Pauzele se repetă săptămânal. Orele sunt în fusul Europe/Bucharest, în pași de 5 minute.'
            : 'Concediul include prima și ultima zi. Pentru o singură zi, selectează aceeași dată.'}</p></div>
        {entries.length === 0 ? <p className="text-sm text-muted-foreground">{kind === 'breaks' ? 'Nu ai pauze adăugate.' : 'Nu ai concedii adăugate.'}</p>
          : <ul className="space-y-3" aria-label={kind === 'breaks' ? 'Lista pauzelor' : 'Lista concediilor'}>{entries.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
            <div className="min-w-0 text-sm"><p>{item.label}</p>{item.reason && <p className="break-words text-muted-foreground">{item.reason}</p>}</div>
            <DeleteInterval label={item.label} disabled={disabled} onDelete={() => remove.mutateAsync({ kind, id: item.id })} />
          </li>)}</ul>}
        <TimeOffForm kind={kind} saved={query.data} disabled={disabled} onAdd={add.mutateAsync} onEdit={() => setFeedback(null)} />
      </section>;
    })}
  </section>;
}
