import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { ErrorMessage } from './error-message';

interface CheckboxFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label: string;
  description?: ReactNode;
  error?: string;
}

export const CheckboxField = forwardRef<HTMLInputElement, CheckboxFieldProps>(
  ({ id, label, description, error, className, 'aria-describedby': describedBy, 'aria-invalid': invalid, ...props }, ref) => {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const descriptionId = `${fieldId}-description`;
    const errorId = `${fieldId}-error`;
    const descriptions = [describedBy, description && descriptionId, error && errorId].filter(Boolean).join(' ');

    return (
      <div className={cn('space-y-1', className)}>
        <div className="flex items-start gap-2">
          <input
            {...props}
            id={fieldId}
            ref={ref}
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            aria-invalid={error ? true : invalid}
            aria-describedby={descriptions || undefined}
          />
          <label htmlFor={fieldId} className="text-sm font-medium">{label}</label>
        </div>
        {description && <div id={descriptionId} className="pl-6 text-sm text-muted-foreground">{description}</div>}
        {error && <ErrorMessage id={errorId} className="pl-6">{error}</ErrorMessage>}
      </div>
    );
  },
);
CheckboxField.displayName = 'CheckboxField';
