import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AdminTools } from './AdminTools';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { adminApi, type AdminDoctor, type DoctorStatus } from './adminApi';

const labels: Record<DoctorStatus, string> = { PENDING: 'În așteptare', APPROVED: 'Aprobat', SUSPENDED: 'Suspendat' };

function DoctorsList({ token, userId }: { token: string | null; userId: string }) {
  const client = useQueryClient();
  const key = ['admin-doctors', userId];
  const [feedback, setFeedback] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'SUSPENDED' }) => adminApi.update(id, status, token),
    retry: false,
    onMutate: async () => { setFeedback(null); await client.cancelQueries({ queryKey: key }); },
    onSuccess: (saved) => {
      client.setQueryData<AdminDoctor[]>(key, (items) => items?.map((item) => item.id === saved.id ? { ...item, ...saved } : item));
      setFeedback(saved.approvalStatus === 'APPROVED' ? 'Medicul a fost aprobat cu succes și poate primi programări.' : 'Medicul a fost suspendat.');
      void client.invalidateQueries({ queryKey: ['admin-stats'] });
      void client.invalidateQueries({ queryKey: ['doctors-search'] });
    },
  });
  const query = useQuery({
    queryKey: key, queryFn: () => adminApi.doctors(token), retry: false, gcTime: 0,
    // Keep a newly suspended doctor visible for feedback and reactivation.
    refetchOnWindowFocus: false,
  });
  const denied = [query.error, change.error].find((error) => error instanceof ApiError && (error.status === 401 || error.status === 403));
  if (denied instanceof ApiError) return <Navigate to={denied.status === 401 ? '/login' : '/'} replace />;
  const doctors = [...(query.data ?? [])].sort((a, b) => Number(b.approvalStatus === 'PENDING') - Number(a.approvalStatus === 'PENDING')
    || a.user.lastName.localeCompare(b.user.lastName, 'ro'));
  return <section className="space-y-4" aria-label="Gestionare medici">
    <h2 className="text-xl font-semibold">Medici — aprobare și suspendare</h2>
    {feedback && <p role="status" className="text-sm font-medium text-primary">{feedback}</p>}
    {change.isError && <ErrorMessage>Starea nu a putut fi actualizată. Încearcă din nou.</ErrorMessage>}
    {query.isPending && <p role="status">Se încarcă medicii…</p>}
    {query.isError && <div className="space-y-3">
      <ErrorMessage>Lista medicilor nu a putut fi încărcată.</ErrorMessage>
      <Button variant="outline" disabled={query.isFetching || change.isPending} onClick={() => void query.refetch()}>Reîncearcă</Button>
    </div>}
    {query.data?.length === 0 && <p>Nu există medici înregistrați.</p>}
    <ul className="space-y-4" aria-label="Lista medicilor">
      {doctors.map((doctor) => <li key={doctor.id}>
        <Card><CardContent className="space-y-3 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h3 className="min-w-0 break-words text-lg font-semibold [overflow-wrap:anywhere]">Dr. {doctor.user.firstName} {doctor.user.lastName}</h3>
            <Badge variant={doctor.approvalStatus === 'SUSPENDED' ? 'destructive' : 'secondary'}>{labels[doctor.approvalStatus]}</Badge>
          </div>
          <p className="break-words text-sm text-muted-foreground">{doctor.clinicName} · {doctor.city}</p>
          {doctor.user.email && <p className="break-all text-sm text-muted-foreground">{doctor.user.email}</p>}
          <p className="text-sm">{doctor.specialties?.map(({ specialty }) => specialty.name).join(', ')}</p>
          <div className="flex flex-wrap gap-3">
            {doctor.approvalStatus !== 'APPROVED' && <Button className="min-h-11 w-full sm:w-auto" disabled={change.isPending} isLoading={change.isPending && change.variables.id === doctor.id && change.variables.status === 'APPROVED'}
              onClick={() => change.mutate({ id: doctor.id, status: 'APPROVED' })}>Aprobă Medic</Button>}
            {doctor.approvalStatus !== 'SUSPENDED' && <Button className="min-h-11 w-full sm:w-auto" variant="outline" disabled={change.isPending} isLoading={change.isPending && change.variables.id === doctor.id && change.variables.status === 'SUSPENDED'}
              onClick={() => change.mutate({ id: doctor.id, status: 'SUSPENDED' })}>Suspendă</Button>}
          </div>
        </CardContent></Card>
      </li>)}
    </ul>
  </section>;
}

export function AdminDoctorsPanel() {
  const { user, token } = useAuth();
  if (user?.role !== 'admin') return null;
  return <DoctorsList key={user.id} userId={user.id} token={token} />;
}

export function AdminDoctorsPage() {
  return <div className="mx-auto max-w-5xl space-y-6 py-8 pb-24 sm:pt-10">
    <header className="space-y-2"><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Panou Administrator</h1>
      <p className="text-muted-foreground">Verifică medicii în așteptare și gestionează medicii aprobați.</p></header>
    <AdminDoctorsPanel />
    <AdminTools />
  </div>;
}
