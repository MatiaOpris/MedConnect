import { useState } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { CardNumberElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AI_DISCLAIMER } from '@medconnect/shared';
import {
  Calendar,
  Clock,
  Video,
  Building2,
  CalendarDays,
  CalendarX,
  RefreshCw,
  Plus,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/Input';
import { ErrorMessage } from '@/components/ui/error-message';
import { useAuth } from '../auth/context/AuthContext';
import {
  getPatientAppointments,
  cancelAppointment,
  retryAppointmentPayment,
  createPaymentSetupIntent,
  replaceAppointmentPaymentMethod,
  type AppointmentItem,
} from './appointmentApi';
import { AppointmentCalendar } from './components/AppointmentCalendar';
import { PaymentCardFields } from './components/PaymentCardFields';
import { PaymentStatusBadge } from './components/PaymentStatusBadge';
import { splitAppointments } from './patientAppointments';
import { AppointmentStatusBadge, appointmentStatusMeta } from './components/AppointmentStatusBadge';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';
import { useAppointmentClock } from './appointmentVideo';

function ReplaceCardForm({ clientSecret, onComplete, onCancel }: { clientSecret: string; onComplete: (setupIntentId: string) => void; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (!stripe || !elements) return;
    const card = elements.getElement(CardNumberElement);
    if (!card) { setError('Introduceți datele cardului.'); return; }
    setBusy(true); setError('');
    const result = await stripe.confirmCardSetup(clientSecret, { payment_method: { card } });
    setBusy(false);
    if (result.error) { setError(result.error.message || 'Metoda de plată nu a putut fi salvată.'); return; }
    onComplete(result.setupIntent.id);
  };
  return <div className="min-w-0 space-y-4 rounded-lg border border-border bg-background p-4" aria-label="Actualizare metodă de plată">
    <PaymentCardFields />
    {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={!stripe || busy} onClick={() => void save()}>{busy ? 'Se verifică…' : 'Salvează cardul'}</Button><Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>Renunță</Button></div>
  </div>;
}

export function AppointmentsPage() {
  const queryClient = useQueryClient();
  const { user, token } = useAuth();
  const patient = user?.role === 'patient';
  const now = useAppointmentClock(patient);
  const queryKey = ['patient-appointments', user?.id];
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>('upcoming');
  const [paymentMethodSetup, setPaymentMethodSetup] = useState<{ id: string; clientSecret: string; stripe: Promise<Stripe | null> } | null>(null);
  const [paymentMethodError, setPaymentMethodError] = useState('');

  // Cancel dialog state
  const [appointmentToCancel, setAppointmentToCancel] = useState<AppointmentItem | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Reschedule dialog state
  const [appointmentToReschedule, setAppointmentToReschedule] = useState<AppointmentItem | null>(null);

  const {
    data: appointments = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () => getPatientAppointments(token),
    enabled: patient,
    gcTime: 0,
    refetchInterval: (query) => {
      if (activeTab !== 'upcoming') return false;
      return query.state.data?.some((appointment) => appointment.paymentStatus === 'PROCESSING') ? 3_000 : 30_000;
    },
    retry: false,
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => cancelAppointment(id, reason, token),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setAppointmentToCancel(null);
      setCancelReason('');
    },
  });
  const paymentRetry = useMutation({
    mutationFn: async (id: string) => {
      const result = await retryAppointmentPayment(id);
      if (result.clientSecret && result.publishableKey?.startsWith('pk_test_')) {
        const stripe = await loadStripe(result.publishableKey);
        if (!stripe) throw new Error('Stripe unavailable');
        const confirmed = await stripe.confirmCardPayment(result.clientSecret);
        if (confirmed.error) throw new Error(confirmed.error.message || 'Authentication failed');
      }
      return result;
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey }); },
  });

  const startPaymentMethodUpdate = async (id: string) => {
    setPaymentMethodError('');
    try {
      const setup = await createPaymentSetupIntent();
      if (!setup.publishableKey?.startsWith('pk_test_')) throw new Error('Plățile cu cardul nu sunt disponibile momentan.');
      setPaymentMethodSetup({ id, clientSecret: setup.clientSecret, stripe: loadStripe(setup.publishableKey) });
    } catch { setPaymentMethodError('Nu s-a putut pregăti formularul pentru metoda de plată.'); }
  };

  const { upcoming: upcomingAppointments, past: pastAppointments } = splitAppointments(appointments, now);

  const currentList = activeTab === 'upcoming' ? upcomingAppointments : pastAppointments;

  const formatDate = (isoStr: string) => {
    return new Date(isoStr).toLocaleDateString('ro-RO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatTime = (startIso: string, endIso: string) => {
    const start = new Date(startIso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
    const end = new Date(endIso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
    return `${start} - ${end}`;
  };

  if (!patient) {
    return (
      <div className="space-y-4 py-8">
        <h1 className="text-3xl font-bold">Programările mele</h1>
        {user ? <p>Această pagină este disponibilă pentru conturile de pacient.</p>
          : <Button asChild><Link to="/login">Autentificare</Link></Button>}
      </div>
    );
  }

  return (
    <div className="py-8 sm:py-10 space-y-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Programările Mele
          </h1>
          <p className="text-muted-foreground text-base mt-1">
            Gestionează consultațiile viitoare, reprogramează sau anulează dacă intervine o urgență.
          </p>
        </div>

        <Link to="/search">
          <Button className="gap-2 bg-primary text-primary-foreground shrink-0">
            <Plus className="h-4 w-4" />
            Programare nouă
          </Button>
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border gap-4 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`pb-3 text-sm font-semibold transition-colors border-b-2 -mb-px whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'upcoming'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Programări Viitoare
          <Badge variant="secondary" className="ml-1 text-xs">
            {upcomingAppointments.length}
          </Badge>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('past')}
          className={`pb-3 text-sm font-semibold transition-colors border-b-2 -mb-px whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'past'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Clock className="h-4 w-4" />
          Istoric & Anulate
          <Badge variant="secondary" className="ml-1 text-xs">
            {pastAppointments.length}
          </Badge>
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div role="status" className="space-y-4">
          <p className="sr-only">Se încarcă programările...</p>
          {[1, 2].map((n) => (
            <Card key={n} className="animate-pulse p-6">
              <div className="h-6 w-48 bg-muted rounded mb-2" />
              <div className="h-4 w-64 bg-muted rounded" />
            </Card>
          ))}
        </div>
      )}

      {/* Error state */}
      {isError && (
        <Card className="border-red-200 bg-red-50/50 dark:border-red-500/40 dark:bg-red-500/10 p-6 space-y-3">
          <ErrorMessage>Nu am putut prelua programările. Verificați conexiunea la rețea.</ErrorMessage>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Reîncearcă
          </Button>
        </Card>
      )}

      {/* Empty state */}
      {!isLoading && !isError && currentList.length === 0 && (
        <Card className="text-center py-12 px-6 border-dashed">
          <CardContent className="space-y-4 max-w-md mx-auto">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Calendar className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-foreground">
                {activeTab === 'upcoming'
                  ? 'Nu ai nicio programare viitoare'
                  : 'Nu ai consultații în istoric'}
              </h3>
              <p className="text-sm text-muted-foreground">
                {activeTab === 'upcoming'
                  ? 'Găsește un medic specialist disponibil și programează o consultație online sau la cabinet.'
                  : 'Toate consultațiile finalizate sau anulate vor apărea aici.'}
              </p>
            </div>
            {activeTab === 'upcoming' && (
              <Link to="/search">
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  Caută un medic
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {/* Appointment Cards List */}
      {!isLoading && !isError && currentList.length > 0 && (
        <div className="space-y-4" role="feed" aria-label="Lista programărilor">
          {currentList.map((app) => {
            const isOnline = app.type === 'ONLINE';
            const isCancelled = app.status === 'CANCELLED';

            return (
              <Card
                key={app.id}
                role="article"
                aria-label={`Programare cu Dr. ${app.doctor?.user?.firstName || ''} ${app.doctor?.user?.lastName || ''}`}
                className="overflow-hidden transition-all hover:shadow-md border"
              >
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    {/* Doctor and specialty */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-bold text-foreground">
                          Dr. {app.doctor?.user?.firstName} {app.doctor?.user?.lastName}
                        </h3>
                        <Badge variant="secondary" className="text-xs">
                          {app.specialty?.name || 'Consultație'}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                          <Calendar className="h-4 w-4 text-primary" />
                          {formatDate(app.startTime)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-foreground">
                          <Clock className="h-4 w-4 text-primary" />
                          {formatTime(app.startTime, app.endTime)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          {isOnline ? (
                            <>
                              <Video className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">Videoconsultație Online</span>
                            </>
                          ) : (
                            <>
                              <Building2 className="h-4 w-4 text-muted-foreground" />
                              <span>{app.doctor?.clinicName}, {app.doctor?.city}</span>
                            </>
                          )}
                        </span>

                        <span>Tarif: {Number(app.price)} RON</span>
                      </div>
                    </div>

                    {/* Status Badge */}
                    <div className="shrink-0 flex flex-row sm:flex-col items-start sm:items-end gap-1">
                      <AppointmentStatusBadge status={app.status} />
                      <span className="text-xs text-muted-foreground sm:text-right">
                        {appointmentStatusMeta[app.status as keyof typeof appointmentStatusMeta]?.hint}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-foreground" aria-label="Detalii plată">
                    <p className="font-semibold">Plată · {Number(app.price).toLocaleString('ro-RO')} RON</p>
                    <div className="flex flex-wrap items-center gap-2"><span className="text-muted-foreground">Stare:</span><PaymentStatusBadge status={app.paymentStatus} /></div>
                    <p>Dată: {new Date(app.paymentUpdatedAt || app.createdAt || app.startTime).toLocaleString('ro-RO')}</p>
                    {app.paymentCardBrand && app.paymentCardLast4 && <p>{app.paymentCardBrand} •••• {app.paymentCardLast4}</p>}
                    {app.stripePaymentIntentId && <p className="break-all text-xs text-muted-foreground">Referință plată: {app.stripePaymentIntentId}</p>}
                    {(app.paymentStatus === 'PAYMENT_FAILED' || app.paymentStatus === 'REQUIRES_ACTION' || (app.paymentStatus === 'PROCESSING' && !app.stripePaymentIntentId)) && app.status === 'PENDING' && <Button size="sm" variant="outline" disabled={paymentRetry.isPending} onClick={() => paymentRetry.mutate(app.id)}>{paymentRetry.isPending ? 'Se reîncearcă…' : app.paymentStatus === 'REQUIRES_ACTION' ? 'Completează autentificarea plății' : 'Reîncearcă plata'}</Button>}
                    {app.paymentStatus === 'PAYMENT_FAILED' && app.status === 'PENDING' && <Button size="sm" variant="outline" onClick={() => void startPaymentMethodUpdate(app.id)}>Actualizează cardul</Button>}
                    {paymentMethodSetup?.id === app.id && <Elements stripe={paymentMethodSetup.stripe} options={{ clientSecret: paymentMethodSetup.clientSecret }}><ReplaceCardForm clientSecret={paymentMethodSetup.clientSecret} onCancel={() => setPaymentMethodSetup(null)} onComplete={async (setupIntentId) => {
                      try {
                        await replaceAppointmentPaymentMethod(app.id, setupIntentId);
                        setPaymentMethodSetup(null);
                        await paymentRetry.mutateAsync(app.id);
                      } catch { setPaymentMethodError('Cardul nu a putut fi actualizat sau plata nu a putut fi reluată.'); }
                    }} /></Elements>}
                    {paymentMethodError && app.paymentStatus === 'PAYMENT_FAILED' && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{paymentMethodError}</p>}
                    {paymentRetry.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">Plata nu a putut fi reîncercată.</p>}
                  </div>

                  {/* Cancellation Reason if present */}
                  {isCancelled && app.cancellationReason && (
                    <div className="text-xs text-red-700 bg-red-50 dark:text-red-300 dark:bg-red-500/10 p-2.5 rounded border border-red-200 dark:border-red-500/30">
                      <strong>Motiv anulare:</strong> {app.cancellationReason}
                    </div>
                  )}

                  {/* Consultation Notes if present */}
                  {activeTab === 'past' && app.consultationNote && (
                    <div className="space-y-3">
                      {app.consultationNote.diagnosis?.trim() && (
                        <section aria-label="Diagnostic" className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
                          <h4 className="font-semibold">Diagnostic</h4>
                          <p className="whitespace-pre-wrap break-words">{app.consultationNote.diagnosis}</p>
                        </section>
                      )}
                      {app.consultationNote.recommendations?.trim() && (
                        <section aria-label="Recomandări medicale" className="space-y-1 rounded-lg border bg-muted/40 p-3 text-sm">
                          <h4 className="flex items-center gap-1.5 font-semibold">
                            <FileText className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            Recomandări medicale
                          </h4>
                          <p className="whitespace-pre-wrap break-words">{app.consultationNote.recommendations}</p>
                        </section>
                      )}
                      {app.consultationNote.aiSummary?.trim() && (
                        <section aria-label="Rezumat pe înțelesul tău (AI)" className="space-y-1.5 rounded-lg border bg-secondary p-3 text-sm text-secondary-foreground">
                          <h4 className="font-semibold">Rezumat pe înțelesul tău (AI)</h4>
                          <p className="whitespace-pre-wrap break-words">{app.consultationNote.aiSummary}</p>
                          <small role="note" className="block border-t border-border/60 pt-1.5 text-xs text-muted-foreground">
                            {AI_DISCLAIMER}
                          </small>
                        </section>
                      )}
                    </div>
                  )}

                  {/* Actions for upcoming appointments */}
                  {activeTab === 'upcoming' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
                      <div className="min-w-0 w-full">
                        <AppointmentVideoJoin appointment={app} now={now} token={token} desktopPopup />
                      </div>

                      {Date.parse(app.startTime) > now && <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1.5"
                          onClick={() => setAppointmentToReschedule(app)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reprogramează
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          className="gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-500/10"
                          onClick={() => setAppointmentToCancel(app)}
                        >
                          <CalendarX className="h-3.5 w-3.5" />
                          Anulează
                        </Button>
                      </div>}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {appointmentToCancel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in"
        >
          <Card className="w-full max-w-md shadow-xl border">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-red-600 dark:text-red-400">
                <div className="p-2 bg-red-100 dark:bg-red-500/20 rounded-full">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <h3 id="cancel-modal-title" className="text-lg font-bold text-foreground">
                  Anulare Programare
                </h3>
              </div>

              <p className="text-sm text-muted-foreground">
                Sunteți sigur că doriți să anulați consultația cu Dr.{' '}
                <strong className="text-foreground">
                  {appointmentToCancel.doctor?.user?.firstName} {appointmentToCancel.doctor?.user?.lastName}
                </strong>{' '}
                din data de {formatDate(appointmentToCancel.startTime)}?
              </p>

              <div>
                <label htmlFor="cancel-reason-input" className="block text-xs font-medium text-foreground mb-1">
                  Motivul anulării (opțional):
                </label>
                <Input
                  id="cancel-reason-input"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="ex: Urgență personală sau schimbare program"
                />
              </div>

              {cancelMutation.isError && (
                <ErrorMessage>Nu am putut anula programarea. Încercați din nou.</ErrorMessage>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button
                  variant="outline"
                  onClick={() => {
                    setAppointmentToCancel(null);
                    setCancelReason('');
                  }}
                  disabled={cancelMutation.isPending}
                >
                  Păstrează programarea
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => cancelMutation.mutate({ id: appointmentToCancel.id, reason: cancelReason })}
                  disabled={cancelMutation.isPending}
                >
                  {cancelMutation.isPending ? 'Se anulează...' : 'Confirmă anularea'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Reschedule Modal */}
      {appointmentToReschedule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto animate-in fade-in"
        >
          <Card className="w-full max-w-2xl shadow-xl border my-8">
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div className="flex items-center gap-2">
                  <RefreshCw className="h-5 w-5 text-primary" />
                  <h3 id="reschedule-modal-title" className="text-lg font-bold text-foreground">
                    Reprogramare Consultație
                  </h3>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAppointmentToReschedule(null)}
                >
                  ✕
                </Button>
              </div>

              <p className="text-sm text-muted-foreground">
                Alegeți un nou interval orar disponibil pentru consultația cu Dr.{' '}
                <strong>
                  {appointmentToReschedule.doctor?.user?.firstName}{' '}
                  {appointmentToReschedule.doctor?.user?.lastName}
                </strong>.
              </p>

              <AppointmentCalendar
                doctor={appointmentToReschedule.doctor}
                initialType={appointmentToReschedule.type}
                initialSpecialtyId={appointmentToReschedule.specialtyId}
                reschedulingAppointmentId={appointmentToReschedule.id}
                onSuccess={() => {
                  setAppointmentToReschedule(null);
                }}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
