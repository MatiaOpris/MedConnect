import { useQuery } from '@tanstack/react-query';
import { FileHeart, Pill, ShieldAlert, Stethoscope, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { getAppointmentPatientRecord } from '../doctorAppointmentApi';

const sections = [
  { key: 'allergies', label: 'Alergii', icon: ShieldAlert, empty: 'Nicio alergie înregistrată.' },
  { key: 'chronicConditions', label: 'Afecțiuni cronice', icon: Stethoscope, empty: 'Nicio afecțiune cronică înregistrată.' },
  { key: 'currentMedications', label: 'Medicație curentă', icon: Pill, empty: 'Nicio medicație curentă înregistrată.' },
] as const;

export function PatientRecordModal({
  appointmentId,
  patientName,
  token,
  onClose,
}: {
  appointmentId: string;
  patientName: string;
  token: string | null;
  onClose: () => void;
}) {
  const recordQuery = useQuery({
    queryKey: ['appointment-patient-record', appointmentId],
    queryFn: () => getAppointmentPatientRecord(appointmentId, token),
    retry: false,
    gcTime: 0,
  });

  const record = recordQuery.data;
  const isEmpty =
    record &&
    record.allergies.length === 0 &&
    record.chronicConditions.length === 0 &&
    record.currentMedications.length === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="patient-record-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
    >
      <Card className="w-full max-w-2xl shadow-xl">
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
            <div className="flex items-center gap-2.5">
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <FileHeart className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="patient-record-modal-title" className="text-lg font-bold text-foreground">
                  Dosar medical — {patientName}
                </h3>
                <p className="text-xs text-muted-foreground">
                  Alergii, afecțiuni cronice și medicație curentă declarate de pacient.
                </p>
              </div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Închide dosarul medical">
              <X className="h-4 w-4" />
            </Button>
          </div>

          {recordQuery.isPending && (
            <p role="status" className="py-4 text-sm text-muted-foreground">
              Se încarcă dosarul medical…
            </p>
          )}

          {recordQuery.isError && (
            <div className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 dark:border-red-500/40 dark:bg-red-500/10">
              <ErrorMessage>Nu am putut încărca dosarul medical al pacientului.</ErrorMessage>
              <Button variant="outline" size="sm" onClick={() => void recordQuery.refetch()}>
                Reîncearcă
              </Button>
            </div>
          )}

          {recordQuery.isSuccess && isEmpty && (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              Pacientul nu are date înregistrate în dosarul medical.
            </p>
          )}

          {recordQuery.isSuccess && !isEmpty && record && (
            <div className="grid gap-3 sm:grid-cols-3">
              {sections.map(({ key, label, icon: Icon, empty }) => (
                <div key={key} className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>{label}</span>
                  </div>
                  {record[key].length === 0 ? (
                    <p className="text-xs text-muted-foreground">{empty}</p>
                  ) : (
                    <ul className="list-disc space-y-1 pl-4 text-sm text-foreground">
                      {record[key].map((item) => (
                        <li key={item} className="break-words">{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}

          {record?.updatedAt && (
            <p className="text-xs text-muted-foreground">
              Ultima actualizare: {new Date(record.updatedAt).toLocaleDateString('ro-RO')}
            </p>
          )}

          <div className="flex justify-end border-t border-border pt-3">
            <Button variant="outline" onClick={onClose}>
              Închide
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
