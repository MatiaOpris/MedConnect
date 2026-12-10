import { useId } from 'react';
import { FileText } from 'lucide-react';
import type { AppointmentItem } from './appointmentApi';

export function ConsultationRecommendations({ note }: { note: AppointmentItem['consultationNote'] }) {
  const headingId = useId();
  const recommendations = note?.recommendations?.trim();
  const diagnosis = note?.diagnosis?.trim();

  return (
    <section aria-labelledby={headingId} className="min-w-0 space-y-3 rounded-lg border border-border bg-muted/40 p-4">
      <h3 id={headingId} className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
        Recomandări medicale
      </h3>
      {diagnosis && <dl className="space-y-1 text-sm">
        <dt className="font-medium text-muted-foreground">Diagnostic</dt>
        <dd className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{diagnosis}</dd>
      </dl>}
      {recommendations
        ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground [overflow-wrap:anywhere]">{recommendations}</p>
        : <p className="text-sm text-muted-foreground">Medicul nu a adăugat încă recomandări pentru această consultație.</p>}
    </section>
  );
}
