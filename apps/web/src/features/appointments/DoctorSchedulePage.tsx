import { AppointmentStatus, ConsultationType } from '@medconnect/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { fetchApi } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';
import { useAppointmentClock, type AppointmentVideoDetails } from './appointmentVideo';

interface DoctorAppointment extends AppointmentVideoDetails {
  patient: { firstName: string; lastName: string };
  specialty: { name: string };
}

const dateFormat = new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
});

export function DoctorSchedulePage() {
  const { user, token } = useAuth();
  const doctor = user?.role === 'doctor';
  const now = useAppointmentClock(doctor);
  const query = useQuery({
    queryKey: ['doctor-appointments', user?.id],
    queryFn: () => fetchApi<DoctorAppointment[]>('/appointments/my-doctor', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }),
    enabled: doctor,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: 30_000,
    retry: false,
  });
  const upcoming = (query.data ?? []).filter(({ endTime, status }) =>
    Date.parse(endTime) > now && (status === AppointmentStatus.PENDING || status === AppointmentStatus.CONFIRMED));

  return (
    <div className="space-y-5 pb-24 pt-8 sm:pt-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Agenda programărilor</h1>
        <p className="text-muted-foreground">Vezi programările și intră în consultațiile online confirmate.</p>
      </header>
      {!user ? <Button asChild><Link to="/login">Autentificare</Link></Button>
        : !doctor ? <p>Această pagină este disponibilă pentru conturile de medic.</p>
        : query.isPending ? <p role="status">Se încarcă programările…</p>
        : query.isError ? (
          <Card><CardContent className="space-y-3 p-5">
            <ErrorMessage>Agenda nu a putut fi încărcată.</ErrorMessage>
            <Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>Încearcă din nou</Button>
          </CardContent></Card>
        ) : upcoming.length === 0 ? <Card><CardContent className="p-5">Nu ai programări viitoare.</CardContent></Card>
        : (
          <ul className="space-y-4" aria-label="Programări din agendă">
            {upcoming.map((appointment) => (
              <li key={appointment.id}>
                <Card>
                  <CardContent className="space-y-3 p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-xl font-semibold">{appointment.patient.firstName} {appointment.patient.lastName}</h2>
                      <Badge variant="secondary">{appointment.status === AppointmentStatus.CONFIRMED ? 'Confirmată' : 'În așteptare'}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {appointment.specialty.name} · {appointment.type === ConsultationType.ONLINE ? 'Online' : 'La cabinet'} ·{' '}
                      <time dateTime={appointment.startTime}>{dateFormat.format(new Date(appointment.startTime))}</time>
                    </p>
                    <AppointmentVideoJoin appointment={appointment} token={token} now={now} />
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
