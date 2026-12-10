import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pill, Stethoscope, ShieldAlert, FileHeart, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { useAuth } from '../auth/context/AuthContext';
import { profileApi, type MedicalRecordData } from './profileApi';

const sections = [
  { key: 'allergies', label: 'Alergii', icon: ShieldAlert, empty: 'Nu ai alergii înregistrate.' },
  { key: 'chronicConditions', label: 'Afecțiuni cronice', icon: Stethoscope, empty: 'Nu ai afecțiuni cronice înregistrate.' },
  { key: 'currentMedications', label: 'Medicație curentă', icon: Pill, empty: 'Nu ai medicație curentă înregistrată.' },
] as const;

type SectionKey = (typeof sections)[number]['key'];

const toLines = (items: string[]) => items.join('\n');
const fromLines = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

function isEmptyRecord(record?: MedicalRecordData | null) {
  return !record || sections.every(({ key }) => record[key].length === 0);
}

function MedicalRecordEditor({
  record,
  token,
  onDone,
}: {
  record: MedicalRecordData;
  token: string | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<SectionKey, string>>({
    allergies: toLines(record.allergies),
    chronicConditions: toLines(record.chronicConditions),
    currentMedications: toLines(record.currentMedications),
  });

  const save = useMutation({
    mutationFn: () =>
      profileApi.updateMedicalRecord(
        {
          allergies: fromLines(values.allergies),
          chronicConditions: fromLines(values.chronicConditions),
          currentMedications: fromLines(values.currentMedications),
        },
        token,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['contact-profile'] });
      onDone();
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {sections.map(({ key, label }) => (
        <div key={key} className="space-y-1.5">
          <label htmlFor={`record-${key}`} className="text-sm font-medium">
            {label} <span className="font-normal text-muted-foreground">(câte unul pe linie)</span>
          </label>
          <textarea
            id={`record-${key}`}
            rows={3}
            value={values[key]}
            onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
            className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      ))}
      {save.isError && <ErrorMessage>Nu am putut salva dosarul medical. Încercați din nou.</ErrorMessage>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <Button type="button" variant="outline" onClick={onDone} disabled={save.isPending}>
          Renunță
        </Button>
        <Button type="submit" isLoading={save.isPending}>
          {save.isPending ? 'Se salvează…' : 'Salvează'}
        </Button>
      </div>
    </form>
  );
}

export function MedicalRecordPage() {
  const { user, token } = useAuth();
  const [editing, setEditing] = useState(false);
  const patient = user?.role === 'patient';

  const profile = useQuery({
    queryKey: ['contact-profile', user?.id],
    queryFn: () => profileApi.get(token),
    enabled: patient,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const record: MedicalRecordData = profile.data?.medicalRecord ?? {
    allergies: [],
    chronicConditions: [],
    currentMedications: [],
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Dosarul meu medical</h1>
          <p className="mt-1 text-sm text-muted-foreground">Alergii, afecțiuni cronice și medicația curentă.</p>
        </div>
        {patient && profile.isSuccess && !editing && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Pencil />
            Editează
          </Button>
        )}
      </div>

      {!user && (
        <Card>
          <CardContent className="p-6">
            <p>
              Te rugăm să te <Link to="/login" className="text-primary underline">autentifici</Link> pentru a vedea dosarul medical.
            </p>
          </CardContent>
        </Card>
      )}

      {user && !patient && (
        <Card>
          <CardContent className="p-6 text-muted-foreground">Dosarul medical este disponibil doar conturilor de pacient.</CardContent>
        </Card>
      )}

      {patient && profile.isPending && (
        <div role="status" className="space-y-4">
          <p className="sr-only">Se încarcă dosarul medical...</p>
          {[1, 2, 3].map((n) => (
            <Card key={n} className="animate-pulse p-6">
              <div className="mb-3 h-5 w-40 rounded bg-muted" />
              <div className="h-4 w-64 rounded bg-muted" />
            </Card>
          ))}
        </div>
      )}

      {patient && profile.isError && (
        <Card className="space-y-3 border-red-300 bg-red-50 p-6 dark:border-red-500/40 dark:bg-red-500/10">
          <ErrorMessage>Nu am putut încărca dosarul medical. Dacă sesiunea a expirat, autentifică-te din nou.</ErrorMessage>
          <Button variant="outline" size="sm" disabled={profile.isFetching} onClick={() => void profile.refetch()}>
            Reîncearcă
          </Button>
        </Card>
      )}

      {patient && profile.isSuccess && editing && (
        <Card>
          <CardContent className="p-6">
            <MedicalRecordEditor record={record} token={token} onDone={() => setEditing(false)} />
          </CardContent>
        </Card>
      )}

      {patient && profile.isSuccess && !editing && isEmptyRecord(profile.data.medicalRecord) && (
        <Card className="border-dashed text-center">
          <CardContent className="mx-auto max-w-md space-y-4 p-8">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <FileHeart className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-foreground">Dosarul tău medical este gol</h2>
            <p className="text-sm text-muted-foreground">
              Adaugă alergiile, afecțiunile cronice și medicația ta, pentru ca medicii să aibă o imagine completă.
            </p>
            <Button onClick={() => setEditing(true)}>Completează dosarul</Button>
          </CardContent>
        </Card>
      )}

      {patient && profile.isSuccess && !editing && !isEmptyRecord(profile.data.medicalRecord) && (
        <div className="grid gap-4 md:grid-cols-3">
          {sections.map(({ key, label, icon: Icon, empty }) => (
            <Card key={key}>
              <CardHeader className="flex-row items-center gap-2 space-y-0 pb-3">
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
                <h2 className="font-semibold">{label}</h2>
              </CardHeader>
              <CardContent>
                {record[key].length === 0 ? (
                  <p className="text-sm text-muted-foreground">{empty}</p>
                ) : (
                  <ul className="list-disc space-y-1 pl-5 text-sm">
                    {record[key].map((item) => (
                      <li key={item} className="break-words">{item}</li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {patient && profile.isSuccess && profile.data.medicalRecord?.updatedAt && !editing && (
        <p className="text-xs text-muted-foreground">
          Ultima actualizare: {new Date(profile.data.medicalRecord.updatedAt).toLocaleDateString('ro-RO')}
        </p>
      )}
    </div>
  );
}
