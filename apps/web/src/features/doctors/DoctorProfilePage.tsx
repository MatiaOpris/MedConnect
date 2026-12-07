import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { getDoctorProfile, type DoctorProfileDetails } from './doctorProfileApi';
import { AppointmentCalendar } from '../appointments/components/AppointmentCalendar';

const consultationLabels = { ONLINE: 'Online', IN_PERSON: 'La cabinet' };
const priceFormat = new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 2 });

function DoctorDetails({ doctor }: { doctor: DoctorProfileDetails }) {
  const { user, clinicName, city, specialties, bio, experienceYears, consultationTypes } = doctor;
  const hasConsultations = consultationTypes.length > 0;

  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          {specialties.length > 0 && (
            <ul aria-label="Specialități" className="flex flex-wrap gap-2">
              {specialties.map(({ specialty }) => (
                <li key={specialty.id}>
                  <Badge variant="secondary" className="uppercase tracking-wide">{specialty.name}</Badge>
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-2">
            <h1 className="break-words text-2xl font-bold tracking-tight sm:text-3xl">Dr. {user.firstName} {user.lastName}</h1>
            <p className="text-sm text-muted-foreground">{[clinicName, city].filter(Boolean).join(' · ')}</p>
          </div>
          {(experienceYears > 0 || bio?.trim()) && (
            <section className="space-y-2 border-t pt-4" aria-labelledby="about-doctor">
              <h2 id="about-doctor" className="text-base font-semibold">Despre medic</h2>
              {experienceYears > 0 && (
                <p className="text-sm text-muted-foreground">{experienceYears} {experienceYears === 1 ? 'an' : 'ani'} de experiență</p>
              )}
              {bio?.trim() && <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{bio}</p>}
            </section>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-5" aria-labelledby="doctor-consultations">
          <h2 id="doctor-consultations" className="text-lg font-semibold">Consultații</h2>
          {hasConsultations ? (
            <dl className="space-y-2 text-sm">
              {consultationTypes.map(({ type, durationMinutes, price }) => (
                <div key={type} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <dt className="font-medium">{consultationLabels[type]}</dt>
                  <dd className="text-muted-foreground">{durationMinutes} min · {priceFormat.format(Number(price))} lei</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted-foreground">Medicul nu are tipuri de consultație configurate.</p>
          )}
          <div className="space-y-2 border-t pt-3">
            <Button
              disabled={!hasConsultations}
              onClick={() => {
                const el = document.getElementById('booking-calendar-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Alege un interval
            </Button>
          </div>
        </CardContent>
      </Card>

      {hasConsultations && (
        <section
          id="booking-calendar-section"
          className="col-span-full min-w-0 border-t pt-8 space-y-4"
          aria-labelledby="booking-heading"
        >
          <h2 id="booking-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            Calendar & Disponibilitate Consultații
          </h2>
          <Card className="min-w-0">
            <CardContent className="p-5 sm:p-6">
              <AppointmentCalendar doctor={doctor} />
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}

export function DoctorProfilePage() {
  const { id = '' } = useParams<'id'>();
  const profile = useQuery({
    queryKey: ['doctor-profile', id],
    queryFn: () => getDoctorProfile(id),
    enabled: Boolean(id),
    retry: false,
  });

  const notFound = !id || (profile.error instanceof ApiError && profile.error.status === 404);

  return (
    <div className="space-y-5 py-8 sm:py-10">
      <Link to="/search" className="inline-flex items-center gap-2 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
        <ArrowLeft aria-hidden="true" className="size-4" />
        Înapoi la rezultate
      </Link>

      {notFound ? (
        <Card><CardContent className="p-6"><h1 className="text-xl font-semibold">Profilul medicului nu a fost găsit.</h1></CardContent></Card>
      ) : profile.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">Se încarcă profilul medicului…</p>
      ) : profile.isError ? (
        <Card>
          <CardContent className="space-y-3 p-6">
            <h1 className="text-xl font-semibold">Profil medic</h1>
            <ErrorMessage>Profilul nu a putut fi încărcat. Încearcă din nou.</ErrorMessage>
            <Button variant="outline" disabled={profile.isFetching} onClick={() => void profile.refetch()}>
              Încearcă din nou
            </Button>
          </CardContent>
        </Card>
      ) : (
        <DoctorDetails doctor={profile.data} />
      )}
    </div>
  );
}
