import { useState } from 'react';
import { AppointmentStatus, ConsultationType } from '@medconnect/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';
import { useAppointmentClock, type AppointmentVideoDetails } from './appointmentVideo';
import { getDoctorAppointments, updateDoctorAppointment, type DoctorAppointment } from './doctorAppointmentApi';
import { ConsultationNotes } from './ConsultationNotes';

const statusLabels: Record<AppointmentVideoDetails['status'], string> = {
  PENDING: 'În așteptare',
  CONFIRMED: 'Confirmată',
  REJECTED: 'Refuzată',
  CANCELLED: 'Anulată',
  COMPLETED: 'Finalizată',
};
const dateFormat = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
});
const timeFormat = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Bucharest' });
const dateKeyFormat = new Intl.DateTimeFormat('en', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Bucharest' });

function dateKey(iso: string) {
  const parts = Object.fromEntries(dateKeyFormat.formatToParts(new Date(iso)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function DoctorAgenda({ userId, token }: { userId: string; token: string | null }) {
  const queryClient = useQueryClient();
  const queryKey = ['doctor-appointments', userId];
  const now = useAppointmentClock(true);
  const [status, setStatus] = useState('');
  const [date, setDate] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const change = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'confirm' | 'reject'; reason: string; patientName: string }) =>
      updateDoctorAppointment(id, action, reason, token),
    retry: false,
    onMutate: async () => {
      setFeedback(null);
      await queryClient.cancelQueries({ queryKey });
    },
    onSuccess: (saved, variables) => {
      queryClient.setQueryData<DoctorAppointment[]>(queryKey, (items) =>
        items?.map((item) => item.id === variables.id ? { ...item, ...saved } : item));
      if (variables.id === rejectId) {
        setRejectId(null);
        setReason('');
      }
      setFeedback({ type: 'success', message: `Programarea pentru ${variables.patientName} a fost ${variables.action === 'confirm' ? 'confirmată' : 'refuzată'}.` });
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error, variables) => {
      setFeedback({ type: 'error', message: error instanceof ApiError && error.status === 409
        ? 'Starea programării s-a schimbat. Verifică lista actualizată înainte de a încerca din nou.'
        : 'Programarea nu a putut fi actualizată. Încearcă din nou.' });
      if (error instanceof ApiError && error.status === 409) {
        if (variables.id === rejectId) setRejectId(null);
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
  const query = useQuery({
    queryKey,
    queryFn: () => getDoctorAppointments(token),
    gcTime: 0,
    staleTime: 0,
    refetchInterval: change.isPending ? false : 30_000,
    refetchOnWindowFocus: !change.isPending,
    retry: false,
  });
  const appointments = (query.data ?? [])
    .filter((appointment) => (!status || appointment.status === status) && (!date || dateKey(appointment.startTime) === date))
    .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));

  return (
    <>
      <section aria-label="Filtre programări" className="flex flex-wrap items-end gap-4 rounded-xl border border-border p-4">
        <div className="w-full space-y-1.5 sm:w-auto">
          <label htmlFor="appointment-status" className="text-sm font-medium">Stare</label>
          <select id="appointment-status" value={status} onChange={(event) => setStatus(event.target.value)}
            className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">Toate stările</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="w-full space-y-1.5 sm:w-auto">
          <label htmlFor="appointment-date" className="text-sm font-medium">Data programării</label>
          <Input id="appointment-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </div>
        <Button variant="outline" disabled={!status && !date} onClick={() => { setStatus(''); setDate(''); }}>Resetează filtrele</Button>
        <p className="w-full text-sm text-muted-foreground">Datele și orele sunt afișate în fusul Europe/Bucharest.</p>
      </section>
      {feedback?.type === 'success' && <p role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm font-medium text-primary">{feedback.message}</p>}
      {feedback?.type === 'error' && <ErrorMessage className="rounded-lg border border-error/30 bg-error/5 p-4">{feedback.message}</ErrorMessage>}
      {query.isError && (
        <Card><CardContent className="space-y-3 p-5">
          <ErrorMessage>Agenda nu a putut fi actualizată. Încearcă să încarci din nou programările.</ErrorMessage>
          <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching || change.isPending}>Încearcă din nou</Button>
        </CardContent></Card>
      )}
      {query.isPending ? <Card className="p-5 sm:p-6"><p role="status">Se încarcă programările…</p></Card>
        : query.data && appointments.length === 0 ? (
          <Card className="border-dashed"><CardContent className="p-5 text-sm text-muted-foreground sm:p-6">{query.data.length === 0 ? 'Nu ai programări.' : 'Nu există programări pentru filtrele selectate.'}</CardContent></Card>
        ) : query.data && (
          <ul className="space-y-4" aria-label="Programări din agendă">
            {appointments.map((appointment) => {
              const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
              const rejecting = rejectId === appointment.id;
              const busy = change.isPending && change.variables?.id === appointment.id;
              return (
                <li key={appointment.id}>
                  <Card aria-label={`Programare pentru ${patientName}`}>
                    <CardContent className="space-y-4 p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="min-w-0 break-words text-lg font-semibold [overflow-wrap:anywhere]">{patientName}</h2>
                        <StatusBadge status={appointment.status} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {appointment.specialty.name} · {appointment.type === ConsultationType.ONLINE ? 'Online' : 'La cabinet'} ·{' '}
                        <time dateTime={appointment.startTime}>{dateFormat.format(new Date(appointment.startTime))}</time>
                        {' – '}<time dateTime={appointment.endTime}>{timeFormat.format(new Date(appointment.endTime))}</time>
                      </p>
                      {appointment.status === AppointmentStatus.REJECTED && appointment.cancellationReason &&
                        <p className="text-sm text-muted-foreground">Motivul refuzului — {appointment.cancellationReason}</p>}
                      {appointment.status === AppointmentStatus.PENDING && (
                        <div className="space-y-3 border-t border-border pt-3">
                          {rejecting ? (
                            <form className="space-y-3" onSubmit={(event) => {
                              event.preventDefault();
                              if (!change.isPending) change.mutate({ id: appointment.id, action: 'reject', reason, patientName });
                            }}>
                              <label htmlFor={`reject-${appointment.id}`} className="block text-sm font-medium">Motivul refuzului (opțional)</label>
                              <Input id={`reject-${appointment.id}`} value={reason} onChange={(event) => setReason(event.target.value)} disabled={change.isPending} autoFocus />
                              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                                <Button className="min-h-11 w-full sm:w-auto" type="submit" variant="destructive" disabled={change.isPending} isLoading={busy}>Confirmă refuzul</Button>
                                <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={change.isPending} onClick={() => { setRejectId(null); setReason(''); }}>Renunță</Button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                              <Button className="min-h-11 w-full sm:w-auto" disabled={change.isPending} isLoading={busy} onClick={() => change.mutate({ id: appointment.id, action: 'confirm', reason: '', patientName })}>Confirmă</Button>
                              <Button className="min-h-11 w-full text-error sm:w-auto" variant="outline" disabled={change.isPending} onClick={() => { setRejectId(appointment.id); setReason(''); setFeedback(null); }}>Refuză</Button>
                            </div>
                          )}
                        </div>
                      )}
                      <AppointmentVideoJoin appointment={appointment} token={token} now={now} />
                      <ConsultationNotes appointment={appointment} token={token} userId={userId} now={now} onEdit={() => setFeedback(null)} onSaved={(note) => {
                        queryClient.setQueryData<DoctorAppointment[]>(queryKey, (items) => items?.map((item) =>
                          item.id === appointment.id ? { ...item, consultationNote: note, status: 'COMPLETED' } : item));
                        setFeedback({ type: 'success', message: `Notițele consultației pentru ${patientName} au fost salvate.` });
                        void queryClient.invalidateQueries({ queryKey });
                        void queryClient.invalidateQueries({ queryKey: ['patient-appointments'] });
                      }} />
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}
export function DoctorSchedulePage() {
  const { user, token } = useAuth();
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-24 pt-8 sm:pt-10">
      <PageHeader title="Agenda programărilor" description="Filtrează programările, confirmă sau refuză cererile și intră în consultațiile online confirmate." />
      {!user ? <Button asChild><Link to="/login">Autentificare</Link></Button>
        : user.role !== 'doctor' ? <p>Această pagină este disponibilă pentru conturile de medic.</p>
        : <DoctorAgenda key={user.id} userId={user.id} token={token} />}
    </div>
  );
}
