import * as React from 'react'
import { cn } from '../../lib/utils'
import { AlertCircle, CheckCircle2, Info, XCircle } from 'lucide-react'

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'error' | 'success' | 'info' | 'warning'
  title?: string
}

export const Alert: React.FC<AlertProps> = ({
  variant = 'info',
  title,
  children,
  className,
  ...props
}) => {
  const icons = {
    error: <XCircle className="h-5 w-5 text-red-600 dark:text-red-300 flex-shrink-0" />,
    success: <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-300 flex-shrink-0" />,
    info: <Info className="h-5 w-5 text-blue-600 dark:text-blue-300 flex-shrink-0" />,
    warning: <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-300 flex-shrink-0" />,
  }

  const styles = {
    error: 'bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/40 text-red-900 dark:text-red-300',
    success: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-300',
    info: 'bg-blue-50 dark:bg-blue-500/15 border-blue-200 dark:border-blue-500/40 text-blue-900 dark:text-blue-300',
    warning: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-300',
  }

  return (
    <div
      role="alert"
      className={cn('flex items-start gap-3 p-3.5 rounded-lg border text-sm', styles[variant], className)}
      {...props}
    >
      {icons[variant]}
      <div className="flex-1">
        {title && <h5 className="font-semibold mb-0.5">{title}</h5>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  )
}
