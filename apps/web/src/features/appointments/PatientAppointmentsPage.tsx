import { useEffect, useState } from 'react';
import { AppointmentStatus, ConsultationType } from '@medconnect/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { appointmentCallPath, getPatientAppointments, openCallWindow, splitAppointments, type PatientAppointment } from './patientAppointments';

const statusInfo = {
  PENDING: { label: 'În așteptare', style: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' },
  CONFIRMED: { label: 'Confirmată', style: 'bg-secondary text-secondary-foreground' },
  REJECTED: { label: 'Refuzată', style: 'bg-destructive/10 text-destructive' },
  CANCELLED: { label: 'Anulată', style: 'bg-muted text-muted-foreground' },
  COMPLETED: { label: 'Finalizată', style: 'bg-secondary text-secondary-foreground' },
} satisfies Record<AppointmentStatus, { label: string; style: string }>;

const timeZone = 'Europe/Bucharest';
const dateFormat = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone });
const timeFormat = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone });

function AppointmentCard({ appointment, now }: { appointment: PatientAppointment; now: number }) {
  const { doctor, specialty, startTime, endTime, status, type, consultationNote } = appointment;
  const online = type === ConsultationType.ONLINE;
  const callPath = appointmentCallPath(appointment, now);
  const elapsed = Date.parse(endTime) <= now;
  const showRecommendations = status === AppointmentStatus.COMPLETED || (status === AppointmentStatus.CONFIRMED && elapsed);
  const recommendations = showRecommendations ? consultationNote?.recommendations.trim() : undefined;
  const startDate = dateFormat.format(new Date(startTime));
  const endDate = dateFormat.format(new Date(endTime));
  const endLabel = `${startDate === endDate ? '' : `${endDate} · `}${timeFormat.format(new Date(endTime))}`;

  return (
    <Card>
      <CardContent className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">Dr. {doctor.user.firstName} {doctor.user.lastName}</h2>
          <Badge variant="outline" className={`shrink-0 border-transparent ${statusInfo[status].style}`}>{statusInfo[status].label}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {specialty.name} · {online ? 'Online' : 'La cabinet'} · {startDate} ·{' '}
          <time dateTime={startTime}>{timeFormat.format(new Date(startTime))}</time>–<time dateTime={endTime}>{endLabel}</time>
        </p>
        {callPath && (
          <Button asChild>
            <Link
              to={callPath}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => openCallWindow(callPath, e)}
            >
              Intră în videoconsultație
            </Link>
          </Button>
        )}
        {online && status === AppointmentStatus.PENDING && !elapsed && (
          <p className="text-sm text-muted-foreground">Poți intra în videoconsultație la ora programării, după ce medicul o confirmă.</p>
        )}
        {online && status === AppointmentStatus.CONFIRMED && Date.parse(startTime) > now && (
          <p className="text-sm text-muted-foreground">Linkul pentru videoconsultație va fi disponibil la ora programării.</p>
        )}
        {online && status === AppointmentStatus.CONFIRMED && Date.parse(startTime) <= now && !elapsed && !callPath && (
          <p className="text-sm text-muted-foreground">Linkul pentru videoconsultație nu este disponibil momentan.</p>
        )}
        {recommendations && (
          <div className="border-t pt-4">
            <section className="space-y-1 rounded-lg bg-secondary p-4 text-secondary-foreground" aria-label="Recomandările medicului">
              <h3 className="font-semibold">Recomandările medicului</h3>
              <p className="whitespace-pre-wrap break-words text-sm">{recommendations}</p>
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PatientAppointmentsPage() {
  const { user, token } = useAuth();
  const patient = user?.role === 'patient';
  const [section, setSection] = useState<'upcoming' | 'past'>('upcoming');
  const [now, setNow] = useState(Date.now);
  const query = useQuery({
    queryKey: ['patient-appointments', user?.id],
    queryFn: () => getPatientAppointments(token),
    enabled: patient,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: patient && section === 'upcoming' ? 30_000 : false,
    retry: false,
  });

  useEffect(() => {
    if (!patient) return;
    const refreshClock = () => setNow(Date.now());
    const timer = window.setInterval(refreshClock, 1_000);
    return () => window.clearInterval(timer);
  }, [patient]);

  const appointments = splitAppointments(query.data ?? [], now);
  const upcoming = section === 'upcoming';
  const visible = appointments[section];
  const awaitingConfirmation = upcoming && visible.some(({ status }) => status === AppointmentStatus.PENDING);
  const hasConfirmed = upcoming && visible.some(({ status }) => status === AppointmentStatus.CONFIRMED);
  const unauthorized = query.error instanceof ApiError && query.error.status === 401;

  return (
    <div className="space-y-5 pb-24 pt-8 sm:pt-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Programările mele</h1>
        <p className="text-muted-foreground">{upcoming ? 'Urmărește starea cererilor și consultă istoricul.' : 'Consultă istoricul și recomandările primite de la medic.'}</p>
      </header>

      {!user || unauthorized ? (
        <Card><CardContent className="space-y-3 p-5">
          <p>Autentifică-te pentru a vedea programările tale.</p>
          <Button asChild><Link to="/login">Autentificare</Link></Button>
        </CardContent></Card>
      ) : !patient ? (
        <Card><CardContent className="p-5">Această pagină este disponibilă pentru conturile de pacient.</CardContent></Card>
      ) : (
        <>
          <div className="flex gap-2" role="group" aria-label="Secțiuni programări">
            <Button aria-pressed={upcoming} variant={upcoming ? 'default' : 'outline'} onClick={() => setSection('upcoming')}>Viitoare</Button>
            <Button aria-pressed={!upcoming} variant={upcoming ? 'outline' : 'default'} onClick={() => setSection('past')}>Trecute</Button>
          </div>

          {query.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">Se încarcă programările…</p>
          ) : query.isError && !query.data ? (
            <Card><CardContent className="space-y-3 p-5">
              <ErrorMessage>Programările nu au putut fi încărcate.</ErrorMessage>
              <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Încearcă din nou</Button>
            </CardContent></Card>
          ) : (
            <section className="space-y-4" aria-label={upcoming ? 'Programări viitoare' : 'Programări trecute'}>
              {awaitingConfirmation && (
                <div className="space-y-1 rounded-lg bg-amber-100 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                  <p className="font-semibold">Cereri în așteptare</p>
                  <p className="text-sm">Programarea apare ca fiind confirmată după ce medicul o acceptă.</p>
                </div>
              )}
              {hasConfirmed && (
                <div className="space-y-1 rounded-lg bg-secondary p-4 text-secondary-foreground">
                  <p className="font-semibold">Programări confirmate</p>
                  <p className="text-sm">Medicul a confirmat programările marcate mai jos.</p>
                </div>
              )}
              {visible.length ? (
                <ul className="space-y-4">
                  {visible.map((appointment) => <li key={appointment.id}><AppointmentCard appointment={appointment} now={now} /></li>)}
                </ul>
              ) : (
                <Card><CardContent className="p-5 text-muted-foreground">
                  {upcoming ? 'Nu ai programări viitoare.' : 'Nu ai programări în istoric.'}
                </CardContent></Card>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
