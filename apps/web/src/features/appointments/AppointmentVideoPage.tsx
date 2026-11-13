import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { useAuth } from '../auth/context/AuthContext';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';
import { getPatientAppointments } from './appointmentApi';
import { useAppointmentClock, videoAvailability } from './appointmentVideo';

export function AppointmentVideoPage() {
  const { id } = useParams();
  const { user, token } = useAuth();
  const patient = user?.role === 'patient';
  const now = useAppointmentClock(patient);
  const query = useQuery({
    queryKey: ['patient-appointments', user?.id],
    queryFn: () => getPatientAppointments(token),
    enabled: patient,
    gcTime: 0,
    retry: false,
  });
  const appointment = query.data?.find((item) => item.id === id);
  const availability = appointment ? videoAvailability(appointment, now) : null;

  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold">Videoconsultație</h1>
      {!user ? <Button asChild><Link to="/login">Autentificare</Link></Button>
        : !patient ? <ErrorMessage>Această pagină este disponibilă pentru conturile de pacient.</ErrorMessage>
        : query.isPending ? <p role="status">Se încarcă programarea…</p>
        : query.isError ? <ErrorMessage>Programarea nu a putut fi încărcată.</ErrorMessage>
        : !appointment || availability === 'closed' || availability === 'ended' || availability === 'in-person'
          ? <ErrorMessage>Videoconsultația nu este disponibilă pentru această programare.</ErrorMessage>
          : <AppointmentVideoJoin appointment={appointment} token={token} now={now} />}
      <Button asChild variant="outline"><Link to="/appointments">Înapoi la programări</Link></Button>
    </main>
  );
}
