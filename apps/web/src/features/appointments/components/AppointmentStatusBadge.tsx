import { CheckCircle2, Clock3, CircleCheckBig, XCircle, Ban } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

type Status = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'REJECTED';

export const appointmentStatusMeta: Record<
  Status,
  { label: string; hint: string; icon: typeof Clock3; className: string }
> = {
  PENDING: {
    label: 'În așteptare',
    hint: 'Așteaptă confirmarea medicului.',
    icon: Clock3,
    className: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/40',
  },
  CONFIRMED: {
    label: 'Confirmată',
    hint: 'Programarea este confirmată de medic.',
    icon: CheckCircle2,
    className: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/40',
  },
  COMPLETED: {
    label: 'Finalizată',
    hint: 'Consultația a avut loc.',
    icon: CircleCheckBig,
    className: 'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/40',
  },
  CANCELLED: {
    label: 'Anulată',
    hint: 'Programarea a fost anulată.',
    icon: XCircle,
    className: 'bg-red-100 text-red-900 border-red-300 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/40',
  },
  REJECTED: {
    label: 'Refuzată',
    hint: 'Medicul nu a putut accepta programarea.',
    icon: Ban,
    className: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/40',
  },
};

export function AppointmentStatusBadge({ status }: { status: string }) {
  const meta = appointmentStatusMeta[status as Status];
  if (!meta) return <Badge variant="outline">{status}</Badge>;
  const Icon = meta.icon;
  return (
    <Badge variant="outline" className={`gap-1 ${meta.className}`} title={meta.hint}>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </Badge>
  );
}
