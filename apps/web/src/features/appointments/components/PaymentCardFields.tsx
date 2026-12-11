import { CardNumberElement, CardExpiryElement, CardCvcElement } from '@stripe/react-stripe-js';

const cardFieldStyle = {
  base: {
    color: '#111827',
    fontFamily: 'ui-sans-serif, system-ui, sans-serif',
    fontSize: '16px',
    fontSmoothing: 'antialiased',
    '::placeholder': { color: '#64748b' },
  },
  invalid: { color: '#b91c1c' },
};

const fieldClassName = 'min-w-0 overflow-hidden rounded-md border border-slate-300 bg-white px-3 py-3 shadow-sm transition-colors focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/25';

export function PaymentCardFields() {
  return (
    <div className="space-y-3">
      <div className="min-w-0 space-y-1.5">
        <label className="block text-sm font-medium text-foreground">Număr card</label>
        <div className={fieldClassName}>
          <CardNumberElement options={{ style: cardFieldStyle, placeholder: '4242 4242 4242 4242' }} />
        </div>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="block text-sm font-medium text-foreground">Expiră la</label>
          <div className={fieldClassName}>
            <CardExpiryElement options={{ style: cardFieldStyle }} />
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="block text-sm font-medium text-foreground">Cod de securitate</label>
          <div className={fieldClassName}>
            <CardCvcElement options={{ style: cardFieldStyle }} />
          </div>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">Datele cardului sunt transmise în siguranță procesatorului de plăți.</p>
    </div>
  );
}
