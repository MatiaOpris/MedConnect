import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Download, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { useAuth } from '../auth/context/AuthContext';
import { profileApi } from './profileApi';

export const DELETE_CONFIRMATION_WORD = 'ȘTERGE';

function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function AccountDataActions() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportDone, setExportDone] = useState(false);

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleExport() {
    setExporting(true);
    setExportError(null);
    setExportDone(false);
    try {
      const data = await profileApi.exportData(token);
      downloadJson(data, `medconnect-date-${new Date().toISOString().slice(0, 10)}.json`);
      setExportDone(true);
    } catch {
      setExportError('Nu am putut exporta datele. Încercați din nou.');
    } finally {
      setExporting(false);
    }
  }

  function closeDialog() {
    if (deleting) return;
    setStep(0);
    setConfirmText('');
    setDeleteError(null);
  }

  async function handleDelete() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await profileApi.deleteAccount(token);
      logout();
      navigate('/login', { replace: true });
    } catch {
      setDeleteError('Nu am putut șterge contul. Încercați din nou.');
      setDeleting(false);
    }
  }

  return (
    <>
      <Card className="mx-auto my-6 max-w-lg">
        <CardHeader>
          <h2 className="text-xl font-semibold">Datele tale</h2>
          <p className="text-sm text-muted-foreground">Descarcă o copie a datelor tale sau șterge definitiv contul.</p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Button variant="outline" onClick={() => void handleExport()} isLoading={exporting} className="w-full sm:w-auto">
              {!exporting && <Download />}
              {exporting ? 'Se exportă…' : 'Exportă datele (JSON)'}
            </Button>
            {exportDone && <p role="status" className="text-sm text-primary">Datele au fost descărcate.</p>}
            <ErrorMessage>{exportError}</ErrorMessage>
          </div>

          <div className="rounded-lg border border-red-300 bg-red-50 p-4 space-y-3 dark:border-red-500/40 dark:bg-red-500/10">
            <p className="text-sm font-semibold text-red-800 dark:text-red-300">Zonă periculoasă</p>
            <p className="text-sm text-red-800/90 dark:text-red-200/90">
              Ștergerea contului este permanentă și elimină programările, dosarul medical și celelalte date asociate.
            </p>
            <Button variant="destructive" onClick={() => setStep(1)} className="w-full sm:w-auto">
              <Trash2 />
              Șterge contul
            </Button>
          </div>
        </CardContent>
      </Card>

      {step > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4"
        >
          <Card className="w-full max-w-md shadow-xl">
            <CardContent className="space-y-4 p-6">
              <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
                <div className="rounded-full bg-red-100 p-2 dark:bg-red-500/20">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h3 id="delete-account-title" className="text-lg font-bold text-foreground">
                  Ștergere cont ({step}/2)
                </h3>
              </div>

              {step === 1 && (
                <p className="text-sm text-muted-foreground">
                  Sigur vrei să îți ștergi contul? Toate datele tale vor fi eliminate definitiv. Îți recomandăm să exporți
                  datele înainte.
                </p>
              )}

              {step === 2 && (
                <div className="space-y-2">
                  <label htmlFor="delete-confirm-input" className="block text-sm text-muted-foreground">
                    Pentru a confirma, scrie <strong className="text-foreground">{DELETE_CONFIRMATION_WORD}</strong> mai jos.
                  </label>
                  <input
                    id="delete-confirm-input"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    autoComplete="off"
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              )}

              <ErrorMessage>{deleteError}</ErrorMessage>

              <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={closeDialog} disabled={deleting}>
                  Anulează
                </Button>
                {step === 1 ? (
                  <Button variant="destructive" onClick={() => setStep(2)}>
                    Continuă
                  </Button>
                ) : (
                  <Button
                    variant="destructive"
                    onClick={() => void handleDelete()}
                    disabled={confirmText.trim() !== DELETE_CONFIRMATION_WORD}
                    isLoading={deleting}
                  >
                    {deleting ? 'Se șterge…' : 'Șterge definitiv'}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
