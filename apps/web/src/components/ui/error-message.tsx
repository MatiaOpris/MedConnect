import * as React from 'react';
import { cn } from '@/lib/utils';

/** Connect this id to an input with aria-describedby and set aria-invalid on that input. */
export const ErrorMessage = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, children, ...props }, ref) => {
    if (children == null || children === '' || typeof children === 'boolean') return null;
    return (
      <p ref={ref} role="alert" className={cn('text-sm font-medium text-destructive', className)} {...props}>
        {children}
      </p>
    );
  },
);
ErrorMessage.displayName = 'ErrorMessage';
