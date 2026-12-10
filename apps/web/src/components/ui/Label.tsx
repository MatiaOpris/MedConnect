import * as React from 'react'
import { cn } from '../../lib/utils'

export interface LabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  required?: boolean
}

export const Label = React.forwardRef<HTMLLabelElement, LabelProps>(
  ({ className, required, children, ...props }, ref) => {
    return (
      <label
        ref={ref}
        className={cn('block text-sm font-medium text-foreground mb-1', className)}
        {...props}
      >
        {children}
        {required && <span className="text-red-500 dark:text-red-400 ml-1">*</span>}
      </label>
    )
  }
)

Label.displayName = 'Label'
