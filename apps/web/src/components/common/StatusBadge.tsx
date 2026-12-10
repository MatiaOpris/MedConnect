import { Badge } from '@/components/ui/badge';

const pending = 'border-amber-600/30 bg-amber-500/10 text-amber-800 dark:border-amber-400/30 dark:text-amber-300';
const positive = 'border-primary/30 bg-primary/10 text-primary';
const negative = 'border-error/30 bg-error/10 text-error';
const neutral = 'border-border bg-muted text-muted-foreground';
const statuses = {
  PENDING: { label: 'În așteptare', style: pending },
  CONFIRMED: { label: 'Confirmată', style: positive },
  COMPLETED: { label: 'Finalizată', style: positive },
  CANCELLED: { label: 'Anulată', style: neutral },
  REJECTED: { label: 'Refuzată', style: negative },
  APPROVED: { label: 'Aprobat', style: positive },
  SUSPENDED: { label: 'Suspendat', style: negative },
};

export function StatusBadge({ status }: { status: keyof typeof statuses }) {
  const { label, style } = statuses[status];
  return <Badge variant="outline" className={`shrink-0 ${style}`}>{label}</Badge>;
}
