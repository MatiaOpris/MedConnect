import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { consultationNoteSchema, type ConsultationNote, type ConsultationNoteInput } from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { getConsultationNote, saveConsultationNote, type DoctorAppointment } from './doctorAppointmentApi';

function NoteForm({ appointmentId, note, token, onSaved, onEdit }: {
  appointmentId: string; note: ConsultationNote | null; token: string | null;
  onSaved: (note: ConsultationNote) => void;
  onEdit: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(consultationNoteSchema),
    defaultValues: { diagnosis: note?.diagnosis ?? '', clinicalNotes: note?.clinicalNotes ?? '', recommendations: note?.recommendations ?? '' },
  });

  async function save(data: ConsultationNoteInput) {
    setFailure(null);
    try {
      const saved = await saveConsultationNote(appointmentId, data, token);
      reset({ diagnosis: saved.diagnosis, clinicalNotes: saved.clinicalNotes, recommendations: saved.recommendations });
      onSaved(saved);
    } catch (error) {
      setFailure(error instanceof ApiError && (error.status === 409 || error.status === 400)
        ? 'Notițele nu pot fi salvate în starea sau la ora actuală a programării. Verifică agenda și încearcă din nou.'
        : 'Notițele nu au putut fi salvate. Modificările sunt păstrate, încearcă din nou.');
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(save)} className="space-y-4" onChange={() => { setFailure(null); onEdit(); }}>
      <p className="text-sm text-muted-foreground">Salvarea notițelor marchează consultația ca finalizată. Diagnosticul și recomandările sunt vizibile pacientului.</p>
      <fieldset disabled={isSubmitting} className="space-y-4">
        <legend className="sr-only">Notițele consultației</legend>
        {([
          { name: 'diagnosis', label: 'Diagnostic', maxLength: 500, required: true },
          { name: 'clinicalNotes', label: 'Notițe clinice (doar pentru medic)', maxLength: 5000, required: false },
          { name: 'recommendations', label: 'Recomandări pentru pacient', maxLength: 5000, required: true },
        ] as const).map(({ name, label, maxLength, required }) => {
          const id = `note-${appointmentId}-${name}`;
          const error = errors[name]?.message;
          return (
            <div key={name} className="space-y-1.5">
              <label htmlFor={id} className="block text-sm font-medium">{label}</label>
              <textarea id={id} rows={name === 'diagnosis' ? 2 : 4} maxLength={maxLength} required={required}
                className="w-full rounded-md border border-input bg-card p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-[invalid=true]:border-error"
                aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...register(name)} />
              <ErrorMessage id={`${id}-error`}>{error}</ErrorMessage>
            </div>
          );
        })}
      </fieldset>
      <ErrorMessage>{failure}</ErrorMessage>
      <Button className="min-h-11 w-full sm:w-auto" type="submit" isLoading={isSubmitting}>{isSubmitting ? 'Se salvează…' : 'Salvează notițele'}</Button>
    </form>
  );
}

export function ConsultationNotes({ appointment, token, userId, now, onSaved, onEdit }: {
  appointment: DoctorAppointment; token: string | null; userId: string; now: number;
  onSaved: (note: ConsultationNote) => void;
  onEdit: () => void;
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
    enabled: open && eligible,
    retry: false,
    gcTime: 0,
    // Keep an open editor's draft stable across collapsing/reopening the panel.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  if (!eligible) return null;
  const panelId = `consultation-notes-${appointment.id}`;
  return (
    <section className="space-y-4 border-t border-border pt-3" aria-label="Notițe consultație">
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
          client.setQueryData(queryKey, saved);
          onSaved(saved);
        }} />}
      </div>
    </section>
  );
}
