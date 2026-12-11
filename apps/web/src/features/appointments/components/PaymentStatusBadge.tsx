import { Badge } from '@/components/ui/badge';

const paymentStatusLabels: Record<string, string> = {
  METHOD_REQUIRED: 'Adăugați o metodă de plată',
  AWAITING_APPROVAL: 'În așteptarea aprobării',
  PAYMENT_DUE_AT_CLINIC: 'De achitat la cabinet',
  PROCESSING: 'Plata se procesează',
  REQUIRES_ACTION: 'Necesită confirmare',
  PAID: 'Achitată',
  PAYMENT_FAILED: 'Plata nu a reușit',
  REFUND_PENDING: 'Rambursare în curs',
  REFUNDED: 'Rambursată',
  REFUND_FAILED: 'Rambursarea nu a reușit',
  NOT_CHARGED: 'Neachitată',
};

const paymentStatusClasses: Record<string, string> = {
  METHOD_REQUIRED: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100',
  AWAITING_APPROVAL: 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
  PAYMENT_DUE_AT_CLINIC: 'border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
  PROCESSING: 'border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200',
  REQUIRES_ACTION: 'border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-700 dark:bg-violet-950/60 dark:text-violet-200',
  PAID: 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200',
  PAYMENT_FAILED: 'border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200',
  REFUND_PENDING: 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200',
  REFUNDED: 'border-emerald-300 bg-emerald-100 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200',
  REFUND_FAILED: 'border-rose-300 bg-rose-100 text-rose-900 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200',
  NOT_CHARGED: 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100',
};

export function getPaymentStatusLabel(status?: string | null) {
  return status ? paymentStatusLabels[status] ?? 'Neachitată' : 'Neachitată';
}

export function PaymentStatusBadge({ status }: { status?: string | null }) {
  const key = status ?? 'NOT_CHARGED';
  return (
    <Badge variant="outline" className={`font-medium ${paymentStatusClasses[key] ?? paymentStatusClasses.NOT_CHARGED}`}>
      {getPaymentStatusLabel(key)}
    </Badge>
  );
}
