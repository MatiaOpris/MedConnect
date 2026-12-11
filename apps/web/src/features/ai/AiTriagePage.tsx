import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AI_DISCLAIMER, aiTriageSchema } from '@medconnect/shared';
import { ApiError } from '@/services/api';
import { AlertTriangle, ArrowRight, Sparkles, Stethoscope } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { Input } from '@/components/ui/text-input';
import { getSpecialties } from '../doctors/doctorProfileApi';
import { submitAiTriage } from './aiApi';

export function AiTriagePage() {
  const [symptomsDescription, setSymptomsDescription] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [durationDays, setDurationDays] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const { data: specialties = [] } = useQuery({
    queryKey: ['specialties'],
    queryFn: getSpecialties,
    staleTime: 5 * 60 * 1000,
  });

  const triage = useMutation({
    mutationFn: submitAiTriage,
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setValidationError(null);

    const parsedAge = patientAge.trim() ? Number(patientAge) : undefined;
    const parsedDays = durationDays.trim() ? Number(durationDays) : undefined;

    const result = aiTriageSchema.safeParse({
      symptomsDescription: symptomsDescription.trim(),
      patientAge: Number.isFinite(parsedAge) ? parsedAge : undefined,
      durationDays: Number.isFinite(parsedDays) ? parsedDays : undefined,
    });

    if (!result.success) {
      setValidationError(result.error.issues[0]?.message ?? 'Verificați datele introduse.');
      return;
    }

    triage.mutate(result.data);
  }

  const matchedSpecialtyId =
    triage.data?.suggestedSpecialty.id ??
    specialties.find(
      (s) => s.name.toLowerCase() === triage.data?.suggestedSpecialty.name.toLowerCase(),
    )?.id;

  const searchHref = matchedSpecialtyId
    ? `/search?specialtyId=${encodeURIComponent(matchedSpecialtyId)}`
    : '/search';

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-8 sm:py-10">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Triaj orientativ AI
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Triaj Asistat de AI
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Descrie simptomele tale fără a introduce date personale (nume, CNP, telefon), iar asistentul îți va sugera specialitatea medicală potrivită.
        </p>
      </header>

      <div
        role="note"
        className="flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong>Atenție:</strong> {AI_DISCLAIMER}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Descrie simptomele</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="triage-symptoms" className="text-sm font-medium text-foreground">
                Simptomele tale <span className="text-destructive">*</span>
              </label>
              <textarea
                id="triage-symptoms"
                rows={4}
                value={symptomsDescription}
                onChange={(e) => {
                  setSymptomsDescription(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Ex: Am dureri de cap persistente și amețeli ușoare de 3 zile..."
                aria-invalid={!!validationError}
                aria-describedby={validationError ? 'triage-symptoms-error' : undefined}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <ErrorMessage id="triage-symptoms-error">{validationError}</ErrorMessage>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="triage-age" className="text-sm font-medium text-foreground">
                  Vârsta (opțional)
                </label>
                <Input
                  id="triage-age"
                  type="number"
                  min={1}
                  max={120}
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  placeholder="Ex: 32"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="triage-duration" className="text-sm font-medium text-foreground">
                  Durata în zile (opțional)
                </label>
                <Input
                  id="triage-duration"
                  type="number"
                  min={1}
                  max={365}
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  placeholder="Ex: 3"
                />
              </div>
            </div>

            {triage.isError && (
              <ErrorMessage>
                {triage.error instanceof ApiError && triage.error.status === 401
                  ? 'Autentifică-te în contul de pacient pentru a folosi triajul AI.'
                  : triage.error instanceof ApiError && triage.error.status === 403
                    ? 'Triajul AI este disponibil exclusiv pentru conturile de pacient.'
                    : 'Nu am putut procesa solicitarea de triaj. Încercați din nou.'}
              </ErrorMessage>
            )}

            <Button type="submit" isLoading={triage.isPending} className="w-full sm:w-auto">
              {!triage.isPending && <Sparkles />}
              {triage.isPending ? 'Se analizează…' : 'Analizează simptomele'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {triage.isSuccess && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Stethoscope className="h-5 w-5 text-primary" aria-hidden="true" />
                Specialitate recomandată
              </div>
              <Badge className="text-sm">{triage.data.suggestedSpecialty.name}</Badge>
            </div>

            <p className="text-sm leading-relaxed text-foreground">{triage.data.reasoning}</p>

            <p className="rounded-md border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground">
              {triage.data.disclaimer || AI_DISCLAIMER}
            </p>

            <div className="pt-1">
              <Button asChild className="w-full sm:w-auto">
                <Link to={searchHref}>
                  Caută medici de {triage.data.suggestedSpecialty.name}
                  <ArrowRight />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
