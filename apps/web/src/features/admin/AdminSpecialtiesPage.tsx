import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createSpecialtySchema, type CreateSpecialtyInput } from '@medconnect/shared';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/text-input';
import { ErrorMessage } from '@/components/ui/error-message';
import { ApiError } from '@/services/api';
import { useAuth } from '../auth/context/AuthContext';
import type { SpecialtyItem } from '../doctors/doctorProfileApi';
import { specialtiesApi } from './specialtiesApi';

const duplicateMessage = 'Există deja o specialitate cu acest nume.';

function SpecialtyForm({ specialty, specialties, saving, onSave, onCancel }: {
  specialty: SpecialtyItem | null;
  specialties: SpecialtyItem[];
  saving: boolean;
  onSave: (data: CreateSpecialtyInput) => Promise<unknown>;
  onCancel: () => void;
}) {
  const schema = createSpecialtySchema.superRefine(({ name }, context) => {
    if (specialties.some((item) => item.id !== specialty?.id && item.name.trim().toLowerCase() === name.toLowerCase())) {
      context.addIssue({ code: 'custom', path: ['name'], message: duplicateMessage });
    }
  });
  const { register, handleSubmit, reset, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<CreateSpecialtyInput>({
    resolver: zodResolver(schema),
    defaultValues: { name: specialty?.name ?? '', description: specialty?.description ?? '' },
  });

  async function submit(data: CreateSpecialtyInput) {
    clearErrors('root');
    try {
      await onSave({ ...data, description: data.description || null });
      reset({ name: '', description: '' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setError('name', { message: duplicateMessage }, { shouldFocus: true });
      } else {
        setError('root', { message: error instanceof Error ? error.message : 'Specialitatea nu a putut fi salvată. Încearcă din nou.' });
      }
    }
  }

  return (
    <Card>
      <CardHeader><h2 className="text-xl font-semibold">{specialty ? 'Editează specialitatea' : 'Adaugă o specialitate'}</h2></CardHeader>
      <CardContent>
        <form aria-label={specialty ? 'Editare specialitate' : 'Adăugare specialitate'} noValidate
          onSubmit={handleSubmit(submit)} onChange={() => clearErrors('root')} className="space-y-4">
          <fieldset disabled={saving || isSubmitting} className="min-w-0 space-y-4">
            <legend className="sr-only">Datele specialității</legend>
            <div className="space-y-1.5">
              <label htmlFor="specialty-name" className="text-sm font-medium">Nume specialitate</label>
              <Input id="specialty-name" required maxLength={80} aria-invalid={!!errors.name}
                aria-describedby={errors.name ? 'specialty-name-error' : undefined} {...register('name')} />
              <ErrorMessage id="specialty-name-error">{errors.name?.message}</ErrorMessage>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="specialty-description" className="text-sm font-medium">Descriere (opțional)</label>
              <textarea id="specialty-description" rows={4} maxLength={300}
                className="w-full rounded-md border border-input bg-card p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:text-sm"
                aria-invalid={!!errors.description} aria-describedby={errors.description ? 'specialty-description-error' : undefined}
                {...register('description')} />
              <ErrorMessage id="specialty-description-error">{errors.description?.message}</ErrorMessage>
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" isLoading={saving || isSubmitting}>{specialty ? 'Salvează modificările' : 'Adaugă specialitatea'}</Button>
            {specialty && <Button type="button" variant="outline" disabled={saving || isSubmitting} onClick={onCancel}>Anulează</Button>}
          </div>
          <ErrorMessage>{errors.root?.message}</ErrorMessage>
        </form>
      </CardContent>
    </Card>
  );
}

export function AdminSpecialtiesPage() {
  const { user, token } = useAuth();
  const client = useQueryClient();
  const key = ['admin-specialties', user?.id];
  const [editing, setEditing] = useState<SpecialtyItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const query = useQuery({
    queryKey: key,
    queryFn: () => specialtiesApi.list(token),
    enabled: user?.role === 'admin',
    retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
  });
  const change = useMutation({
    mutationFn: ({ data, id }: { data: CreateSpecialtyInput; id?: string }) => specialtiesApi.save(data, id, token),
    retry: false,
    onMutate: async () => {
      setFeedback(null);
      await client.cancelQueries({ queryKey: key });
    },
    onSuccess: (saved, { id }) => {
      client.setQueryData<SpecialtyItem[]>(key, (items = []) => [...items.filter((item) => item.id !== saved.id), saved]);
      setFeedback(id ? 'Specialitatea a fost actualizată.' : 'Specialitatea a fost adăugată.');
      setEditing(null);
      void client.invalidateQueries({ queryKey: ['specialties'] });
      void client.invalidateQueries({ queryKey: ['doctors-search'] });
      void client.invalidateQueries({ queryKey: ['doctor-profile'] });
      void client.invalidateQueries({ queryKey: ['admin-doctors'] });
    },
  });
  const denied = [query.error, change.error].find((error) => error instanceof ApiError && (error.status === 401 || error.status === 403));
  if (denied instanceof ApiError) return <Navigate to={denied.status === 401 ? '/login' : '/'} replace />;
  const specialties = [...(query.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ro'));

  return (
    <div className="mx-auto max-w-5xl space-y-6 py-8 pb-24 sm:pt-10">
      <header className="space-y-3">
        <Link to="/admin" className="text-sm font-medium text-primary underline underline-offset-2">Panou administrator</Link>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Gestionare specialități</h1>
      </header>
      {feedback && <p role="status" className="text-sm font-medium text-primary">{feedback}</p>}
      {query.isPending && <p role="status">Se încarcă specialitățile…</p>}
      {query.isError && <div className="space-y-3">
        <ErrorMessage>Lista specialităților nu a putut fi încărcată.</ErrorMessage>
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Reîncearcă</Button>
      </div>}
      {query.isSuccess && (
        <div className="grid items-start gap-6 lg:grid-cols-2" onChange={() => setFeedback(null)}>
          <section aria-label="Specialități disponibile" className="space-y-4">
            <h2 className="text-xl font-semibold">Specialități disponibile</h2>
            {specialties.length === 0 && <p className="text-sm text-muted-foreground">Nu există specialități. Adaugă prima specialitate.</p>}
            <ul className="space-y-3">
              {specialties.map((specialty) => (
                <li key={specialty.id}>
                  <Card className={editing?.id === specialty.id ? 'border-primary' : undefined}>
                    <CardContent className="flex items-start justify-between gap-3 p-4">
                      <div className="min-w-0 space-y-1">
                        <h3 className="break-words font-semibold [overflow-wrap:anywhere]">{specialty.name}</h3>
                        {specialty.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{specialty.description}</p>}
                      </div>
                      <Button variant="outline" size="sm" disabled={change.isPending} aria-label={`Editează ${specialty.name}`}
                        onClick={() => { setEditing(specialty); setFeedback(null); }}>Editează</Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
          <SpecialtyForm key={editing?.id ?? 'new'} specialty={editing} specialties={specialties} saving={change.isPending}
            onSave={(data) => change.mutateAsync({ data, id: editing?.id })} onCancel={() => setEditing(null)} />
        </div>
      )}
    </div>
  );
}
