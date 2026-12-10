import { useState } from 'react';
import { AppointmentStatus, ConsultationType, PaymentStatus } from '@medconnect/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileHeart } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';
import { useAppointmentClock, type AppointmentVideoDetails } from './appointmentVideo';
import { PatientRecordModal } from './components/PatientRecordModal';
import { getDoctorAppointments, markClinicAppointmentPaid, updateDoctorAppointment, type DoctorAppointment } from './doctorAppointmentApi';
import { cancelDoctorAppointment } from './appointmentApi';
import { PaymentStatusBadge } from './components/PaymentStatusBadge';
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
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [newStart, setNewStart] = useState('');
  const [reason, setReason] = useState('');
  const [recordTarget, setRecordTarget] = useState<{ appointmentId: string; patientName: string } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const change = useMutation({
    mutationFn: ({ id, action, reason, startTime }: {
      id: string; action: 'confirm' | 'reject' | 'doctor-cancel' | 'doctor-reschedule'; reason: string; patientName: string; startTime?: string;
    }) => updateDoctorAppointment(id, action, reason, token, startTime),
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
      if (variables.id === rescheduleId) {
        setRescheduleId(null);
        setNewStart('');
      }
      const actionLabel = {
        confirm: 'confirmată', reject: 'refuzată', 'doctor-cancel': 'anulată', 'doctor-reschedule': 'reprogramată',
      }[variables.action];
      setFeedback({ type: 'success', message: `Programarea pentru ${variables.patientName} a fost ${actionLabel}.` });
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
  const clinicPaid = useMutation({
    mutationFn: (id: string) => markClinicAppointmentPaid(id, token),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey }); },
  });
  const doctorCancel = useMutation({
    mutationFn: (id: string) => cancelDoctorAppointment(id, token),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey }); },
    onError: () => setFeedback({ type: 'error', message: 'Programarea nu a putut fi anulată.' }),
  });
  const query = useQuery({
    queryKey,
    queryFn: () => getDoctorAppointments(token),
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (query) => {
      if (change.isPending) return false;
      return query.state.data?.some((appointment) => appointment.paymentStatus === 'PROCESSING') ? 5_000 : 30_000;
    },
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
      {feedback?.type === 'success' && <p role="status" className="text-sm font-medium text-primary">{feedback.message}</p>}
      {feedback?.type === 'error' && <ErrorMessage>{feedback.message}</ErrorMessage>}
      {query.isError && (
        <Card><CardContent className="space-y-3 p-5">
          <ErrorMessage>Agenda nu a putut fi actualizată. Încearcă să încarci din nou programările.</ErrorMessage>
          <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching || change.isPending}>Încearcă din nou</Button>
        </CardContent></Card>
      )}
      {query.isPending ? <p role="status">Se încarcă programările…</p>
        : query.data && appointments.length === 0 ? (
          <Card><CardContent className="p-5">{query.data.length === 0 ? 'Nu ai programări.' : 'Nu există programări pentru filtrele selectate.'}</CardContent></Card>
        ) : query.data && (
          <ul className="space-y-4" aria-label="Programări din agendă">
            {appointments.map((appointment) => {
              const patientName = `${appointment.patient.firstName} ${appointment.patient.lastName}`;
              const rejecting = rejectId === appointment.id;
              const rescheduling = rescheduleId === appointment.id;
              const busy = change.isPending && change.variables?.id === appointment.id;
              return (
                <li key={appointment.id}>
                  <Card aria-label={`Programare pentru ${patientName}`}>
                    <CardContent className="space-y-3 p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="text-xl font-semibold">{patientName}</h2>
                        <Badge variant="secondary">{statusLabels[appointment.status]}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {appointment.specialty.name} · {appointment.type === ConsultationType.ONLINE ? 'Online' : 'La cabinet'} ·{' '}
                        <time dateTime={appointment.startTime}>{dateFormat.format(new Date(appointment.startTime))}</time>
                        {' – '}<time dateTime={appointment.endTime}>{timeFormat.format(new Date(appointment.endTime))}</time>
                      </p>
                      {appointment.status === AppointmentStatus.REJECTED && appointment.cancellationReason &&
                        <p className="text-sm text-muted-foreground">Motivul refuzului — {appointment.cancellationReason}</p>}
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-muted-foreground">Plată:</span>
                        <PaymentStatusBadge status={appointment.paymentStatus} />
                        <span className="text-foreground">· {Number(appointment.price).toLocaleString('ro-RO')} RON</span>
                      </div>
                      {appointment.status === AppointmentStatus.CONFIRMED && appointment.paymentStatus === PaymentStatus.PAYMENT_DUE_AT_CLINIC && <Button variant="outline" disabled={clinicPaid.isPending} onClick={() => clinicPaid.mutate(appointment.id)}>Marchează achitat la clinică</Button>}
                      {(appointment.status === AppointmentStatus.PENDING || appointment.status === AppointmentStatus.CONFIRMED) && Date.parse(appointment.startTime) > now && <Button variant="outline" disabled={doctorCancel.isPending} onClick={() => doctorCancel.mutate(appointment.id)}>Anulează programarea</Button>}
                      {appointment.status === AppointmentStatus.PENDING && appointment.doctorApprovedAt && (appointment.paymentStatus === PaymentStatus.PAYMENT_FAILED || appointment.paymentStatus === PaymentStatus.REQUIRES_ACTION) && <p role="status" className="text-sm text-amber-800 dark:text-amber-200">Programare aprobată. Pacientul poate relua plata din contul său.</p>}
                      {appointment.status === AppointmentStatus.PENDING && !appointment.doctorApprovedAt && (
                        <div className="space-y-3 border-t border-border pt-3">
                          {rejecting ? (
                            <form className="space-y-3" onSubmit={(event) => {
                              event.preventDefault();
                              if (!change.isPending) change.mutate({ id: appointment.id, action: 'reject', reason, patientName });
                            }}>
                              <label htmlFor={`reject-${appointment.id}`} className="block text-sm font-medium">Motivul refuzului (opțional)</label>
                              <Input id={`reject-${appointment.id}`} value={reason} onChange={(event) => setReason(event.target.value)} disabled={change.isPending} autoFocus />
                              <div className="flex flex-wrap gap-2">
                                <Button type="submit" variant="destructive" disabled={change.isPending} isLoading={busy}>Confirmă refuzul</Button>
                                <Button variant="outline" disabled={change.isPending} onClick={() => { setRejectId(null); setReason(''); }}>Renunță</Button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              <Button disabled={change.isPending} isLoading={busy} onClick={() => change.mutate({ id: appointment.id, action: 'confirm', reason: '', patientName })}>Confirmă</Button>
                              <Button variant="outline" disabled={change.isPending} onClick={() => { setRejectId(appointment.id); setReason(''); setFeedback(null); }}>Refuză</Button>
                            </div>
                          )}
                        </div>
                      )}
                      {appointment.status === AppointmentStatus.CONFIRMED && (
                        <div className="space-y-3 border-t border-border pt-3">
                          {rescheduling ? (
                            <form className="space-y-3" onSubmit={(event) => {
                              event.preventDefault();
                              if (!change.isPending && newStart) {
                                change.mutate({ id: appointment.id, action: 'doctor-reschedule', reason: '', patientName, startTime: new Date(newStart).toISOString() });
                              }
                            }}>
                              <label htmlFor={`reschedule-${appointment.id}`} className="block text-sm font-medium">Noua dată și oră</label>
                              <Input id={`reschedule-${appointment.id}`} type="datetime-local" value={newStart}
                                onChange={(event) => setNewStart(event.target.value)} disabled={change.isPending} required />
                              <div className="flex flex-wrap gap-2">
                                <Button type="submit" disabled={change.isPending || !newStart} isLoading={busy}>Salvează modificarea</Button>
                                <Button type="button" variant="outline" disabled={change.isPending} onClick={() => { setRescheduleId(null); setNewStart(''); }}>Renunță</Button>
                              </div>
                            </form>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              <Button variant="outline" disabled={change.isPending} onClick={() => { setRescheduleId(appointment.id); setNewStart(''); setFeedback(null); }}>Modifică data</Button>
                              <Button variant="destructive" disabled={change.isPending} isLoading={busy}
                                onClick={() => change.mutate({ id: appointment.id, action: 'doctor-cancel', reason: '', patientName })}>
                                Anulează programarea
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <AppointmentVideoJoin appointment={appointment} token={token} now={now} />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRecordTarget({ appointmentId: appointment.id, patientName })}
                        >
                          <FileHeart className="h-4 w-4" />
                          Dosar medical
                        </Button>
                      </div>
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
      {recordTarget && (
        <PatientRecordModal
          appointmentId={recordTarget.appointmentId}
          patientName={recordTarget.patientName}
          token={token}
          onClose={() => setRecordTarget(null)}
        />
      )}
    </>
  );
}
export function DoctorSchedulePage() {
  const { user, token } = useAuth();
  return (
    <div className="space-y-5 pb-24 pt-8 sm:pt-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Agenda programărilor</h1>
        <p className="text-muted-foreground">Filtrează programările, confirmă sau refuză cererile, modifică programările confirmate și intră în consultațiile online.</p>
      </header>
      {!user ? <Button asChild><Link to="/login">Autentificare</Link></Button>
        : user.role !== 'doctor' ? <p>Această pagină este disponibilă pentru conturile de medic.</p>
        : <DoctorAgenda key={user.id} userId={user.id} token={token} />}
    </div>
  );
}
