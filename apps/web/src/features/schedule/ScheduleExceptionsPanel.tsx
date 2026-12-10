import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { ScheduleExceptionForm } from './ScheduleExceptionForm';
import { describeException, sortScheduleExceptions, type ScheduleException, type ScheduleExceptionInput } from './scheduleExceptions';
import { scheduleExceptionsApi } from './scheduleExceptionsApi';

function ExceptionItem({ item, disabled, onDelete }: {
  item: ScheduleException;
  disabled: boolean;
  onDelete: (id: string) => Promise<unknown>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const deleting = useRef(false);
  const description = describeException(item);
  const cancel = () => { setConfirming(false); setError(null); trigger.current?.focus(); };

  return <li className="space-y-3 rounded-lg border border-border p-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm">{description}</span>
      <Button ref={trigger} variant="ghost" disabled={disabled} aria-label={`Șterge ${item.kind === 'BREAK' ? 'pauza' : 'concediul'} — ${description}`}
        onClick={() => setConfirming(true)}><Trash2 aria-hidden="true" />Șterge</Button>
    </div>
    {confirming && <div role="group" aria-label={`Confirmare ștergere — ${description}`} className="space-y-3 border-t border-border pt-3"
      onKeyDown={(event) => { if (event.key === 'Escape' && !disabled) cancel(); }}>
      <p className="text-sm">Sigur vrei să ștergi {item.kind === 'BREAK' ? 'această pauză' : 'acest concediu'}?</p>
      <div className="flex flex-wrap gap-3">
        <Button autoFocus variant="outline" disabled={disabled} onClick={cancel}>Păstrează</Button>
        <Button variant="destructive" disabled={disabled} onClick={async () => {
          if (disabled || deleting.current) return;
          deleting.current = true;
          setError(null);
          try { await onDelete(item.id); }
          catch { setError('Intervalul nu a putut fi șters. Încearcă din nou.'); }
          finally { deleting.current = false; }
        }}>Confirmă ștergerea</Button>
      </div>
      <ErrorMessage>{error}</ErrorMessage>
    </div>}
  </li>;
}

export function ScheduleExceptionsPanel({ userId, token }: { userId: string; token: string | null }) {
  const client = useQueryClient();
  const key = ['schedule-exceptions', userId];
  const [feedback, setFeedback] = useState<string | null>(null);
  // Match main.tsx: the feature is available through MSW until a backend exists.
  const mockEnabled = import.meta.env.VITE_ENABLE_MSW !== 'false';
  const query = useQuery({
    queryKey: key, queryFn: () => scheduleExceptionsApi.list(token), enabled: mockEnabled,
    retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const add = useMutation({
    mutationFn: (input: ScheduleExceptionInput) => scheduleExceptionsApi.create(input, token),
    onMutate: async () => { setFeedback(null); await client.cancelQueries({ queryKey: key }); },
    onSuccess: (saved) => {
      client.setQueryData<ScheduleException[]>(key, (items = []) => [...items, saved]);
      setFeedback(saved.kind === 'BREAK' ? 'Pauza a fost adăugată.' : 'Concediul a fost adăugat.');
    },
    retry: false,
  });
  const remove = useMutation({
    mutationFn: (id: string) => scheduleExceptionsApi.remove(id, token),
    onMutate: async () => { setFeedback(null); await client.cancelQueries({ queryKey: key }); },
    onSuccess: ({ id }) => {
      client.setQueryData<ScheduleException[]>(key, (items = []) => items.filter((item) => item.id !== id));
      setFeedback('Intervalul a fost șters.');
    },
    retry: false,
  });
  const disabled = add.isPending || remove.isPending;

  return <section aria-labelledby="exceptions-title" className="space-y-6 border-t border-border pt-6">
    <h2 id="exceptions-title" className="text-xl font-semibold">Pauze și concedii</h2>
    {!mockEnabled ? <p className="text-sm text-muted-foreground">Gestionarea pauzelor și concediilor nu este disponibilă momentan.</p> : <>
      <p className="text-sm text-muted-foreground">Mod demonstrativ: intervalele sunt salvate în acest browser și nu blochează programările.</p>
      {query.isPending && <p role="status">Se încarcă pauzele și concediile…</p>}
      {query.isError && <div className="space-y-3">
        <ErrorMessage>Pauzele și concediile nu au putut fi încărcate.</ErrorMessage>
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Reîncarcă pauzele și concediile</Button>
      </div>}
      {feedback && <p role="status" className="text-sm text-primary">{feedback}</p>}
      {query.isSuccess && (['BREAK', 'LEAVE'] as const).map((kind) => {
        const items = sortScheduleExceptions(query.data.filter((item) => item.kind === kind));
        return <section key={kind} aria-label={kind === 'BREAK' ? 'Pauze săptămânale' : 'Zile de concediu'} className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-semibold">{kind === 'BREAK' ? 'Pauze săptămânale' : 'Zile de concediu'}</h3>
            <p className="text-sm text-muted-foreground">{kind === 'BREAK'
              ? 'Pauzele se repetă săptămânal. Orele sunt în fusul Europe/Bucharest, în pași de 5 minute.'
              : 'Concediul include prima și ultima zi. Pentru o singură zi, selectează aceeași dată.'}</p>
          </div>
          {items.length === 0 ? <p className="text-sm text-muted-foreground">{kind === 'BREAK' ? 'Nu ai pauze adăugate.' : 'Nu ai concedii adăugate.'}</p>
            : <ul className="space-y-3" aria-label={kind === 'BREAK' ? 'Lista pauzelor' : 'Lista concediilor'}>
              {items.map((item) => <ExceptionItem key={item.id} item={item} disabled={disabled} onDelete={remove.mutateAsync} />)}
            </ul>}
          <ScheduleExceptionForm kind={kind} items={query.data} disabled={disabled} onAdd={add.mutateAsync} onEdit={() => setFeedback(null)} />
        </section>;
      })}
    </>}
  </section>;
}
