import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Clock, ShieldCheck } from 'lucide-react'
import { Button } from '../../components/ui/Button'

interface RoleViewPageProps {
  title: string
  subtitle: string
  role: string
  actionLabel?: string
}

export const RoleViewPage: React.FC<RoleViewPageProps> = ({
  title,
  subtitle,
  role,
  actionLabel,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 capitalize">
              {role} View
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/dashboard">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Back to Dashboard
            </Button>
          </Link>
          {actionLabel && (
            <Button size="sm">
              {actionLabel}
            </Button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4 shadow-sm">
        <div className="h-12 w-12 rounded-xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center">
          <Clock className="h-6 w-6 text-emerald-600" />
        </div>
        <div className="max-w-md mx-auto space-y-1">
          <h3 className="text-base font-semibold text-slate-900">{title} Module</h3>
          <p className="text-xs text-slate-500">
            This module is part of future sprints. The general layout, header, role-based navigation, and container have been configured in Sprint 1 (Issue #78).
          </p>
        </div>
        <div className="pt-2 inline-flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full font-medium">
          <ShieldCheck className="h-4 w-4" /> Connected to authenticated session
        </div>
      </div>
    </div>
  )
}
