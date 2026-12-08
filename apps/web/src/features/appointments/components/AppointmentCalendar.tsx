import { useState, useMemo } from 'react';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { CardNumberElement, Elements, useElements, useStripe } from '@stripe/react-stripe-js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar as CalendarIcon, Clock, CheckCircle2, AlertCircle, Video, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PaymentCardFields } from './PaymentCardFields';
import type { DoctorProfileDetails } from '../../doctors/doctorProfileApi';
import {
  createAppointment,
  createPaymentSetupIntent,
  rescheduleAppointment,
  type AppointmentItem,
  type ConsultationType,
} from '../appointmentApi';

export interface AppointmentCalendarProps {
  doctor: DoctorProfileDetails;
  initialSpecialtyId?: string;
  initialType?: ConsultationType;
  reschedulingAppointmentId?: string;
  onSuccess?: (appointment: AppointmentItem) => void;
  className?: string;
}

interface DayOption {
  date: Date;
  isoDateStr: string;
  dayOfWeek: 'SUNDAY' | 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY';
  label: string;
  shortDate: string;
  isWorkingDay: boolean;
}

interface TimeSlot {
  timeStr: string; // e.g., "09:30"
  dateTime: Date;
  isAvailable: boolean;
}

function CardSetupForm({ clientSecret, onComplete, onCancel }: { clientSecret: string; onComplete: (id: string) => void; onCancel: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (!stripe || !elements) return;
    setBusy(true); setError('');
    const card = elements.getElement(CardNumberElement);
    if (!card) { setBusy(false); setError('Introduceți datele cardului.'); return; }
    const result = await stripe.confirmCardSetup(clientSecret, { payment_method: { card } });
    setBusy(false);
    if (result.error) { setError(result.error.message || 'Metoda de plată nu a putut fi salvată.'); return; }
    onComplete(result.setupIntent.id);
  };
  return <div className="min-w-0 space-y-4 rounded-lg border border-border bg-background p-4" aria-label="Metodă de plată">
    <div className="space-y-1">
      <h3 className="font-semibold text-foreground">Adăugați un card</h3>
      <p className="text-sm text-muted-foreground">Cardul va fi debitat după aprobarea programării.</p>
    </div>
    <PaymentCardFields />
    {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button onClick={() => void save()} disabled={!stripe || busy}>{busy ? 'Se verifică…' : 'Salvează cardul'}</Button><Button variant="outline" onClick={onCancel} disabled={busy}>Înapoi</Button></div>
  </div>;
}

const DAY_NAMES = ['DUMINICĂ', 'LUNI', 'MARȚI', 'MIERCURI', 'JOI', 'VINERI', 'SÂMBĂTĂ'] as const;
const DAY_KEYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

export function AppointmentCalendar({
  doctor,
  initialSpecialtyId,
  initialType = 'ONLINE',
  reschedulingAppointmentId,
  onSuccess,
  className,
}: AppointmentCalendarProps) {
  const queryClient = useQueryClient();

  const [selectedType, setSelectedType] = useState<ConsultationType>(initialType);
  const [selectedSpecialtyId, setSelectedSpecialtyId] = useState<string>(
    initialSpecialtyId || doctor.specialties[0]?.specialty?.id || '',
  );
  const [selectedDateIndex, setSelectedDateIndex] = useState<number | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bookedAppointment, setBookedAppointment] = useState<AppointmentItem | null>(null);
  const [paymentSetup, setPaymentSetup] = useState<{ clientSecret: string; stripe: Promise<Stripe | null> } | null>(null);

  // Generate next 7 days starting from tomorrow
  const availableDays: DayOption[] = useMemo(() => {
    const days: DayOption[] = [];
    const base = new Date();

    for (let i = 1; i <= 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const dayIndex = d.getDay();
      const dayKey = DAY_KEYS[dayIndex];
      const isWeekend = dayIndex === 0 || dayIndex === 6;

      // Check doctor's weekly schedules if provided
      let isWorking = !isWeekend;
      if (doctor.weeklySchedules && doctor.weeklySchedules.length > 0) {
        isWorking = doctor.weeklySchedules.some(
          (s) => s.dayOfWeek.toUpperCase() === dayKey && !s.isBreak,
        );
      }

      const isoDateStr = d.toISOString().split('T')[0];
      const dayName = DAY_NAMES[dayIndex];
      const shortDate = d.toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' });

      days.push({
        date: d,
        isoDateStr,
        dayOfWeek: dayKey,
        label: `${dayName}, ${shortDate}`,
        shortDate,
        isWorkingDay: isWorking,
      });
    }

    return days;
  }, [doctor.weeklySchedules]);

  const defaultDateIndex = useMemo(() => {
    const idx = availableDays.findIndex((d) => d.isWorkingDay);
    return idx !== -1 ? idx : 0;
  }, [availableDays]);

  const activeDayIndex = selectedDateIndex !== null ? selectedDateIndex : defaultDateIndex;
  const activeDay = availableDays[activeDayIndex] || availableDays[0];

  // Selected consultation type details
  const typeConfig = doctor.consultationTypes.find((t) => t.type === selectedType);
  const duration = typeConfig?.durationMinutes || 30;
  const price = typeConfig ? Number(typeConfig.price) : Number(doctor.consultationFee || 150);

  // Generate slots for active day
  const slots: TimeSlot[] = useMemo(() => {
    if (!activeDay || !activeDay.isWorkingDay) return [];

    const result: TimeSlot[] = [];
    const schedule = doctor.weeklySchedules?.find((s) => s.dayOfWeek.toUpperCase() === activeDay.dayOfWeek);

    const startHour = schedule ? parseInt(schedule.startTime.split(':')[0], 10) : 9;
    const endHour = schedule ? parseInt(schedule.endTime.split(':')[0], 10) : 17;

    for (let h = startHour; h < endHour; h++) {
      for (const m of [0, 30]) {
        const d = new Date(activeDay.date);
        d.setHours(h, m, 0, 0);

        const timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
        // Deterministic mock availability: lunch hours or some middle slots are occupied
        const isOccupied = (h === 12 && m === 0) || (h === 14 && m === 30) || (h === 11 && m === 0 && d.getDate() % 2 === 0);

        result.push({
          timeStr,
          dateTime: d,
          isAvailable: !isOccupied,
        });
      }
    }

    return result;
  }, [activeDay, doctor.weeklySchedules]);

  // Booking / Rescheduling mutation
  const bookingMutation = useMutation({
    mutationFn: async ({ setupIntentId }: { setupIntentId?: string } = {}) => {
      if (!selectedSlot) throw new Error('Vă rugăm să alegeți un interval orar.');

      if (reschedulingAppointmentId) {
        return rescheduleAppointment(reschedulingAppointmentId, selectedSlot.dateTime.toISOString());
      }

      return createAppointment({
        doctorId: doctor.id,
        specialtyId: selectedSpecialtyId || doctor.specialties[0]?.specialty?.id || '',
        type: selectedType,
        startTime: selectedSlot.dateTime.toISOString(),
        ...(setupIntentId ? { setupIntentId } : {}),
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['patient-appointments'] });
      setBookedAppointment(data);
      if (onSuccess) onSuccess(data);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Nu s-a putut efectua programarea.';
      setErrorMessage(msg);
    },
  });

  const startBooking = async () => {
    setErrorMessage(null);
    if (reschedulingAppointmentId || selectedType === 'IN_PERSON') { bookingMutation.mutate({}); return; }
    try {
      const setup = await createPaymentSetupIntent();
      if (!setup.publishableKey?.startsWith('pk_test_')) throw new Error('Plățile cu cardul nu sunt disponibile momentan.');
      setPaymentSetup({ clientSecret: setup.clientSecret, stripe: loadStripe(setup.publishableKey) });
    } catch { setErrorMessage('Nu s-a putut pregăti formularul de plată. Încercați din nou.'); }
  };

  const handleDaySelect = (index: number) => {
    setSelectedDateIndex(index);
    setSelectedSlot(null);
    setErrorMessage(null);
  };

  const handleSlotSelect = (slot: TimeSlot) => {
    if (!slot.isAvailable) return;
    setSelectedSlot(slot);
    setErrorMessage(null);
  };

  if (bookedAppointment) {
    return (
      <Card className="border-emerald-200 bg-emerald-50/60 p-6 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-emerald-900">
            {reschedulingAppointmentId ? 'Programare reprogramată cu succes!' : 'Programare realizată cu succes!'}
          </h3>
          <p className="text-sm text-emerald-700">
            Ați rezervat o consultație {selectedType === 'ONLINE' ? 'Online' : 'la cabinet'} cu Dr.{' '}
            {doctor.user.firstName} {doctor.user.lastName} pentru data de{' '}
            <strong className="font-semibold">
              {new Date(bookedAppointment.startTime).toLocaleDateString('ro-RO', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </strong>.
          </p>
        </div>
        <div className="pt-2">
          <Button
            onClick={() => setBookedAppointment(null)}
            variant="outline"
            size="sm"
            className="border-emerald-300 text-emerald-800 hover:bg-emerald-100"
          >
            Rezervă o altă consultație
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className={`space-y-6 ${className || ''}`} aria-label="Calendar programări">
      {/* Consultation Type & Specialty Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-2">
            Tip Consultație
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={selectedType === 'ONLINE' ? 'default' : 'outline'}
              className="gap-2 justify-start h-auto py-2.5 px-3"
              onClick={() => {
                setSelectedType('ONLINE');
                setSelectedSlot(null);
              }}
            >
              <Video className="h-4 w-4 shrink-0 text-primary" />
              <div className="text-left leading-tight">
                <div className="font-medium text-sm">Online (Video)</div>
                <div className="text-xs text-muted-foreground">La distanță</div>
              </div>
            </Button>

            <Button
              type="button"
              variant={selectedType === 'IN_PERSON' ? 'default' : 'outline'}
              className="gap-2 justify-start h-auto py-2.5 px-3"
              onClick={() => {
                setSelectedType('IN_PERSON');
                setSelectedSlot(null);
              }}
            >
              <Building2 className="h-4 w-4 shrink-0 text-primary" />
              <div className="text-left leading-tight">
                <div className="font-medium text-sm">La cabinet</div>
                <div className="text-xs text-muted-foreground">{doctor.city}</div>
              </div>
            </Button>
          </div>
        </div>

        {doctor.specialties.length > 1 && (
          <div>
            <label htmlFor="calendar-specialty-select" className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-2">
              Specialitate
            </label>
            <select
              id="calendar-specialty-select"
              value={selectedSpecialtyId}
              onChange={(e) => setSelectedSpecialtyId(e.target.value)}
              className="w-full h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {doctor.specialties.map(({ specialty }) => (
                <option key={specialty.id} value={specialty.id}>
                  {specialty.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Days Tabs (Horizontal scroll on mobile) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-foreground inline-flex items-center gap-1.5">
            <CalendarIcon className="h-4 w-4 text-primary" />
            Alege ziua consultației
          </span>
          <span className="text-xs text-muted-foreground">
            Durată: {duration} min · Tarif: {price} lei
          </span>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
          {availableDays.map((day, idx) => {
            const isSelected = activeDayIndex === idx;
            return (
              <button
                key={day.isoDateStr}
                type="button"
                disabled={!day.isWorkingDay}
                onClick={() => handleDaySelect(idx)}
                className={`shrink-0 flex flex-col items-center justify-center p-3 rounded-lg border text-center transition-all min-w-[5.5rem] ${
                  isSelected
                    ? 'border-primary bg-primary text-primary-foreground font-semibold shadow-sm'
                    : day.isWorkingDay
                    ? 'border-border bg-card text-foreground hover:border-primary/50 hover:bg-muted/50 cursor-pointer'
                    : 'border-dashed border-muted text-muted-foreground bg-muted/20 opacity-50 cursor-not-allowed'
                }`}
              >
                <span className="text-xs uppercase font-medium tracking-wider">
                  {day.dayOfWeek.slice(0, 3)}
                </span>
                <span className="text-base font-bold mt-0.5">{day.shortDate}</span>
                {!day.isWorkingDay && <span className="text-[10px] mt-0.5 text-red-500">Liber</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Slots Area */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-foreground inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-primary" />
            Sloturi orare disponibile ({activeDay?.label})
          </span>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Liber
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-300" /> Ocupat
            </span>
          </div>
        </div>

        {!activeDay.isWorkingDay ? (
          <Card className="bg-muted/30 border-dashed text-center p-6">
            <p className="text-sm text-muted-foreground">Medicul nu are program de consultații în această zi.</p>
          </Card>
        ) : slots.length === 0 ? (
          <Card className="bg-muted/30 border-dashed text-center p-6">
            <p className="text-sm text-muted-foreground">Nu există sloturi configurate pentru această zi.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {slots.map((slot) => {
              const isSelected = selectedSlot?.timeStr === slot.timeStr;
              return (
                <button
                  key={slot.timeStr}
                  type="button"
                  disabled={!slot.isAvailable}
                  onClick={() => handleSlotSelect(slot)}
                  className={`h-11 rounded-lg border text-sm font-medium transition-all ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm ring-2 ring-emerald-400'
                      : slot.isAvailable
                      ? 'bg-white hover:bg-emerald-50 border-emerald-200 text-slate-800 hover:border-emerald-400 cursor-pointer'
                      : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                  }`}
                  aria-label={`Ora ${slot.timeStr} - ${slot.isAvailable ? 'Liber' : 'Ocupat'}`}
                >
                  {slot.timeStr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Slot Summary & Action Confirmation */}
      {selectedSlot && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div>
                <h4 className="font-bold text-foreground">
                  Sumar Rezervare
                </h4>
                <p className="text-xs text-muted-foreground">
                  Verifică detaliile înainte de confirmare
                </p>
              </div>
              <Badge variant="outline" className="text-xs font-semibold text-primary border-primary">
                {price} lei
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <span className="text-xs text-muted-foreground block">Medic:</span>
                <span className="font-medium text-foreground">
                  Dr. {doctor.user.firstName} {doctor.user.lastName}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Dată & Oră:</span>
                <span className="font-medium text-foreground">
                  {activeDay.label} la {selectedSlot.timeStr}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block">Tip:</span>
                <span className="font-medium text-foreground">
                  {selectedType === 'ONLINE' ? 'Videoconsultație' : `Cabinet (${doctor.clinicName})`}
                </span>
              </div>
            </div>
            <p className="text-sm font-semibold">Total: {price.toLocaleString('ro-RO')} RON</p>
            {selectedType === 'IN_PERSON' && <p className="text-sm">Plată la clinică · cardul nu va fi cerut online.</p>}

            {errorMessage && (
              <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 p-2.5 rounded border border-red-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Button
                onClick={() => void startBooking()}
                disabled={bookingMutation.isPending}
                className="w-full sm:w-auto min-w-[180px] bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {bookingMutation.isPending ? (
                  'Se procesează...'
                ) : reschedulingAppointmentId ? (
                  'Confirmă reprogramarea'
                ) : selectedType === 'ONLINE' ? (
                  'Adaugă cardul și solicită'
                ) : (
                  'Confirmă programarea'
                )}
              </Button>
            </div>
            {paymentSetup && <Elements stripe={paymentSetup.stripe} options={{ clientSecret: paymentSetup.clientSecret }}>
              <CardSetupForm clientSecret={paymentSetup.clientSecret} onCancel={() => setPaymentSetup(null)} onComplete={(setupIntentId) => { setPaymentSetup(null); bookingMutation.mutate({ setupIntentId }); }} />
            </Elements>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
