import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { consultationNoteSchema, type ConsultationNote, type ConsultationNoteInput } from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { getConsultationNote, saveConsultationNote, type DoctorAppointment } from './doctorAppointmentApi';
import { previewConsultationSummary } from '../ai/aiApi';
import { Sparkles } from 'lucide-react';

function NoteForm({ appointmentId, note, token, onSaved, onEdit }: {
  appointmentId: string; note: ConsultationNote | null; token: string | null;
  onSaved: (note: ConsultationNote) => void; onEdit: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [showSummary, setShowSummary] = useState(!!note?.aiSummary);
  const [summaryFailure, setSummaryFailure] = useState<string | null>(null);
  const [summaryStatus, setSummaryStatus] = useState<string | null>(null);
  const [disclaimer, setDisclaimer] = useState<string | null>(null);
  const generationLock = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current?.abort(); };
  }, []);
  const { register, handleSubmit, reset, trigger, getValues, setValue, clearErrors, formState: { errors, isSubmitting } } = useForm<z.input<typeof consultationNoteSchema>, unknown, ConsultationNoteInput>({
    resolver: zodResolver(consultationNoteSchema),
    defaultValues: { diagnosis: note?.diagnosis ?? '', clinicalNotes: note?.clinicalNotes ?? '', recommendations: note?.recommendations ?? '', aiSummary: note?.aiSummary ?? null },
  });
  function removeSummary(message: string | null = null) {
    setValue('aiSummary', null, { shouldDirty: true }); clearErrors('aiSummary');
    setShowSummary(false); setDisclaimer(null); setSummaryStatus(message); setSummaryFailure(null);
  }
  function sourceChanged() {
    if (getValues('aiSummary')) removeSummary('Diagnosticul sau recomandările s-au schimbat. Rezumatul anterior a fost eliminat din salvare; generează un rezumat nou.');
  }
  async function generateSummary() {
    if (generationLock.current || isSubmitting) return;
    generationLock.current = true;
    setSummaryFailure(null); setSummaryStatus(null); setFailure(null); onEdit();
    try {
      if (!await trigger(['diagnosis', 'recommendations'], { shouldFocus: true }) || !mounted.current) return;
      const draft = { diagnosis: getValues('diagnosis').trim(), recommendations: getValues('recommendations').trim() };
      const controller = new AbortController(); request.current = controller; setGenerating(true);
      const preview = await previewConsultationSummary(appointmentId, draft, token, controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      // Discard a response if its source was changed while the request was in flight.
      if (getValues('diagnosis').trim() !== draft.diagnosis || getValues('recommendations').trim() !== draft.recommendations) {
        setSummaryStatus('Datele consultației s-au schimbat. Generează din nou rezumatul.'); return;
      }
      setValue('aiSummary', preview.summary, { shouldDirty: true, shouldValidate: true });
      setShowSummary(true); setDisclaimer(preview.disclaimer);
      setSummaryStatus('Rezumat generat pentru previzualizare. Nu este încă salvat.');
    } catch (error) {
      if (!mounted.current || request.current?.signal.aborted) return;
      setSummaryFailure(error instanceof ApiError && [400, 401, 403, 404, 409].includes(error.status)
        ? 'Rezumatul nu poate fi generat pentru această consultație. Verifică sesiunea, datele și starea programării.'
        : 'Rezumatul nu a putut fi generat. Notițele și previzualizarea existentă sunt păstrate; încearcă din nou.');
    } finally {
      generationLock.current = false;
      if (mounted.current) setGenerating(false);
    }
  }
  async function save(data: ConsultationNoteInput) {
    if (generationLock.current) return;
    setFailure(null);
    try {
      const saved = await saveConsultationNote(appointmentId, data, token);
      reset({ diagnosis: saved.diagnosis, clinicalNotes: saved.clinicalNotes, recommendations: saved.recommendations, aiSummary: saved.aiSummary ?? null });
      setShowSummary(!!saved.aiSummary); setSummaryStatus(null); setSummaryFailure(null);
      onSaved(saved);
    } catch (error) {
      setFailure(error instanceof ApiError && (error.status === 409 || error.status === 400)
        ? 'Notițele nu pot fi salvate în starea sau la ora actuală a programării. Verifică agenda și încearcă din nou.'
        : 'Notițele nu au putut fi salvate. Modificările sunt păstrate, încearcă din nou.');
    }
  }
  return <form noValidate onSubmit={handleSubmit(save)} className="space-y-4" onChange={() => { setFailure(null); onEdit(); }}>
    <p className="text-sm text-muted-foreground">Salvarea notițelor marchează consultația ca finalizată. Diagnosticul și recomandările sunt vizibile pacientului.</p>
    <fieldset disabled={isSubmitting || generating} className="min-w-0 space-y-4">
      <legend className="sr-only">Notițele consultației</legend>
      {([
        { name: 'diagnosis', label: 'Diagnostic', maxLength: 500, required: true },
        { name: 'clinicalNotes', label: 'Notițe clinice (doar pentru medic)', maxLength: 5000, required: false },
        { name: 'recommendations', label: 'Recomandări pentru pacient', maxLength: 5000, required: true },
      ] as const).map(({ name, label, maxLength, required }) => {
        const id = `note-${appointmentId}-${name}`;
        const error = errors[name]?.message;
        return <div key={name} className="space-y-1.5">
          <label htmlFor={id} className="block text-sm font-medium">{label}</label>
          <textarea id={id} rows={name === 'diagnosis' ? 2 : 4} maxLength={maxLength} required={required}
            className="w-full rounded-md border border-input bg-card p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-[invalid=true]:border-error"
            aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
            {...register(name, name === 'clinicalNotes' ? undefined : { onChange: sourceChanged })} />
          <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>
        </div>;
      })}
      <section aria-label="Rezumat pentru pacient (AI)" className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
        <h3 className="flex items-center gap-2 font-semibold"><Sparkles aria-hidden="true" className="h-4 w-4 text-primary" />Rezumat pentru pacient (AI)</h3>
        <p className="text-sm text-muted-foreground">Generează o variantă pe înțelesul pacientului din diagnostic și recomandări. Notițele clinice private nu sunt trimise pentru generare.</p>
        <Button className="min-h-11 w-full sm:w-auto" variant="outline" isLoading={generating} onClick={() => void generateSummary()}>
          {generating ? 'Se generează rezumatul…' : 'Generează rezumat pentru pacient'}
        </Button>
        {summaryStatus && <p role="status" className="text-sm text-primary">{summaryStatus}</p>}
        <ErrorMessage>{summaryFailure}</ErrorMessage>
        {showSummary && <div className="space-y-2">
          <label htmlFor={`note-${appointmentId}-aiSummary`} className="block text-sm font-medium">Previzualizare rezumat pentru pacient</label>
          <textarea id={`note-${appointmentId}-aiSummary`} rows={6} maxLength={2000}
            className="w-full rounded-md border border-input bg-card p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-[invalid=true]:border-error"
            aria-invalid={!!errors.aiSummary} aria-describedby={`note-${appointmentId}-summary-help${errors.aiSummary ? ` note-${appointmentId}-summary-error` : ''}`}
            {...register('aiSummary', { setValueAs: (value: unknown) => typeof value === 'string' && value.trim() ? value : null })} />
          <ErrorMessage id={`note-${appointmentId}-summary-error`}>{errors.aiSummary?.message}</ErrorMessage>
          <p id={`note-${appointmentId}-summary-help`} className="text-sm text-muted-foreground">Verifică și editează rezumatul înainte de salvare (maximum 2000 de caractere). Pacientul îl va vedea după „Salvează notițele”.</p>
          {disclaimer && <p role="note" className="text-sm text-muted-foreground">{disclaimer}</p>}
          <Button variant="ghost" onClick={() => { removeSummary('Rezumatul a fost eliminat din draft. Salvează notițele pentru a păstra modificarea.'); onEdit(); }}>Elimină rezumatul</Button>
        </div>}
      </section>
    </fieldset>
    <ErrorMessage>{failure}</ErrorMessage>
    <Button className="min-h-11 w-full sm:w-auto" type="submit" disabled={generating} isLoading={isSubmitting}>{isSubmitting ? 'Se salvează…' : 'Salvează notițele'}</Button>
  </form>;
}

export function ConsultationNotes({ appointment, token, userId, now, onSaved, onEdit }: {
  appointment: DoctorAppointment; token: string | null; userId: string; now: number;
  onSaved: (note: ConsultationNote) => void; onEdit: () => void;
}) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const eligible = (appointment.status === 'CONFIRMED' || appointment.status === 'COMPLETED') && Date.parse(appointment.startTime) <= now;
  const queryKey = ['consultation-note', userId, appointment.id];
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      try { return await getConsultationNote(appointment.id, token); }
      catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
    },
    enabled: open && eligible, retry: false, gcTime: 0,
    // An open editor must keep its draft when the agenda polls or the panel is collapsed.
    staleTime: Infinity, refetchOnWindowFocus: false,
  });
  if (!eligible) return null;
  const panelId = `consultation-notes-${appointment.id}`;
  return <section className="space-y-4 border-t border-border pt-3" aria-label="Notițe consultație">
    <Button className="min-h-11 w-full sm:w-auto" variant="outline" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
      {open ? 'Ascunde notițele' : 'Notițe consultație'}
    </Button>
    <div id={panelId} hidden={!open}>
      {open && query.isPending && <p role="status">Se încarcă notițele…</p>}
      {open && query.isError && <div className="space-y-3">
        <ErrorMessage>Notițele nu au putut fi încărcate.</ErrorMessage>
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Reîncearcă încărcarea</Button>
      </div>}
      {query.isSuccess && <NoteForm appointmentId={appointment.id} note={query.data} token={token} onEdit={onEdit} onSaved={(saved) => {
        client.setQueryData(queryKey, saved); onSaved(saved);
      }} />}
    </div>
  </section>;
}
