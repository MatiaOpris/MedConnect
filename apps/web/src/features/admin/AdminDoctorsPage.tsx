import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import { adminApi, type AdminDoctor } from './adminApi';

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
      {feedback && <p role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm font-medium text-primary">{feedback}</p>}
      {change.isError && <ErrorMessage className="rounded-lg border border-error/30 bg-error/5 p-4">Starea nu a putut fi actualizată. Încearcă din nou.</ErrorMessage>}
      {query.isPending && <Card className="p-5 sm:p-6"><p role="status">Se încarcă medicii…</p></Card>}
      {query.isError && <Card className="space-y-3 p-5 sm:p-6">
        <ErrorMessage>Lista medicilor nu a putut fi încărcată.</ErrorMessage>
        <Button variant="outline" disabled={query.isFetching || change.isPending} onClick={() => void query.refetch()}>Reîncearcă</Button>
      </Card>}
      {query.data?.length === 0 && <Card className="border-dashed p-5 text-sm text-muted-foreground sm:p-6">Nu există medici înregistrați.</Card>}
      <ul className="space-y-4" aria-label="Lista medicilor">
        {query.data?.map((doctor) => <li key={doctor.id}>
          <Card><CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h3 className="min-w-0 break-words text-lg font-semibold [overflow-wrap:anywhere]">Dr. {doctor.user.firstName} {doctor.user.lastName}</h3>
              <StatusBadge status={doctor.approvalStatus} />
            </div>
            <p className="break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{doctor.clinicName} · {doctor.city}</p>
            <p className="break-all text-sm text-muted-foreground">{doctor.user.email}</p>
            <p className="break-words text-sm [overflow-wrap:anywhere]">{doctor.specialties.map(({ specialty }) => specialty.name).join(', ')}</p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {doctor.approvalStatus !== 'APPROVED' && <Button className="min-h-11 w-full sm:w-auto" disabled={change.isPending} isLoading={change.isPending && change.variables.id === doctor.id}
                onClick={() => change.mutate({ id: doctor.id, status: 'APPROVED' })}>Aprobă Medic</Button>}
              {doctor.approvalStatus !== 'SUSPENDED' && <Button className="min-h-11 w-full text-error sm:w-auto" variant="outline" disabled={change.isPending}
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
  return <div className="mx-auto max-w-5xl space-y-6 pb-24 pt-8 sm:pt-10">
    <PageHeader title="Panou Administrator" description="Verifică medicii înregistrați și gestionează aprobarea sau suspendarea profilurilor." />
    <AdminDoctorsPanel />
  </div>;
}
