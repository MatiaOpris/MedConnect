import { useState } from 'react';
import { Navigate } from 'react-router-dom';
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
      void client.invalidateQueries({ queryKey: key });
      void client.invalidateQueries({ queryKey: ['admin-stats'] });
      void client.invalidateQueries({ queryKey: ['doctors-search'] });
    },
  });
  const query = useQuery({ queryKey: key, queryFn: () => adminApi.doctors(token), retry: false, gcTime: 0 });
  const denied = [query.error, change.error].find((error) => error instanceof ApiError && (error.status === 401 || error.status === 403));
  if (denied instanceof ApiError) return <Navigate to={denied.status === 401 ? '/login' : '/'} replace />;
  return (
    <section className="space-y-4" aria-label="Gestionare medici">
      <h2 className="text-xl font-semibold">Medici — aprobare și suspendare</h2>
      {feedback && <p role="status" className="text-sm text-primary">{feedback}</p>}
      {change.isError && <ErrorMessage>Starea nu a putut fi actualizată. Încearcă din nou.</ErrorMessage>}
      {query.isPending && <p role="status">Se încarcă medicii…</p>}
      {query.isError && <div className="space-y-3">
        <ErrorMessage>Lista medicilor nu a putut fi încărcată.</ErrorMessage>
        <Button variant="outline" disabled={query.isFetching || change.isPending} onClick={() => void query.refetch()}>Reîncearcă</Button>
      </div>}
      {query.data?.length === 0 && <p>Nu există medici înregistrați.</p>}
      <ul className="space-y-4" aria-label="Lista medicilor">
        {query.data?.map((doctor) => <li key={doctor.id}>
          <Card><CardContent className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">Dr. {doctor.user.firstName} {doctor.user.lastName}</h3>
              <Badge variant="secondary">{labels[doctor.approvalStatus]}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{doctor.clinicName} · {doctor.city}</p>
            <p className="break-all text-sm text-muted-foreground">{doctor.user.email}</p>
            <p className="text-sm">{doctor.specialties.map(({ specialty }) => specialty.name).join(', ')}</p>
            <div className="flex flex-wrap gap-3">
              {doctor.approvalStatus !== 'APPROVED' && <Button disabled={change.isPending} isLoading={change.isPending && change.variables.id === doctor.id}
                onClick={() => change.mutate({ id: doctor.id, status: 'APPROVED' })}>Aprobă Medic</Button>}
              {doctor.approvalStatus !== 'SUSPENDED' && <Button variant="outline" disabled={change.isPending}
                onClick={() => change.mutate({ id: doctor.id, status: 'SUSPENDED' })}>Suspendă</Button>}
            </div>
          </CardContent></Card>
        </li>)}
      </ul>
    </section>
  );
}

export function AdminDoctorsPanel() {
  const { user, token } = useAuth();
  if (user?.role !== 'admin') return null;
  return <DoctorsList key={user.id} userId={user.id} token={token} />;
}

export function AdminDoctorsPage() {
  return <div className="space-y-6 py-10"><h1 className="text-3xl font-bold">Panou Administrator</h1><AdminDoctorsPanel /></div>;
}
