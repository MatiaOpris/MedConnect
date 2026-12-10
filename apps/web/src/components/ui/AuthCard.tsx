import React from 'react'
import { Activity } from 'lucide-react'

interface AuthCardProps {
  title: string
  subtitle?: string
  children: React.ReactNode
  footer?: React.ReactNode
}

export const AuthCard: React.FC<AuthCardProps> = ({
  title,
  subtitle,
  children,
  footer,
}) => {
  return (
    <div className="w-full max-w-md mx-auto py-10 sm:py-14">
      {/* Brand Header */}
      <div className="flex flex-col items-center mb-6">
        <div className="h-12 w-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20 dark:shadow-emerald-950/60 mb-3">
          <Activity className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">MedConnect</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Integrated Healthcare Platform</p>
      </div>

      {/* Card Content */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-6 sm:p-8">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
        </div>

        {children}

        {footer && (
          <div className="mt-6 pt-5 border-t border-border text-center text-sm text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
