import React from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/context/AuthContext'
import type { UserRole } from '../auth/types/auth'
import {
  Calendar,
  FileText,
  Pill,
  Users,
  Clock,
  Stethoscope,
  Building2,
  BarChart3,
  ArrowRight,
  ShieldCheck,
  User,
} from 'lucide-react'

export const DashboardPage: React.FC = () => {
  const { user, token } = useAuth()
  const role: UserRole = user?.role || 'patient'

  const roleConfigs = {
    patient: {
      badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      greeting: `Welcome back, ${user?.name || user?.email}!`,
      description: 'Manage your medical consultations, diagnostic files, and active prescriptions from your personal patient portal.',
      cards: [
        {
          title: 'My Appointments',
          desc: 'Schedule and manage upcoming clinic consultations',
          href: '/appointments',
          icon: Calendar,
          stat: '2 upcoming',
        },
        {
          title: 'Medical Records',
          desc: 'Access your health history, lab results, and reports',
          href: '/records',
          icon: FileText,
          stat: '5 documents',
        },
        {
          title: 'Prescriptions',
          desc: 'Active medical prescriptions & treatment instructions',
          href: '/prescriptions',
          icon: Pill,
          stat: '1 active',
        },
      ],
    },
    doctor: {
      badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
      greeting: `Welcome back, Dr. ${user?.name || user?.email}!`,
      description: 'Manage your patient roster, daily consultation schedule, and diagnostic records.',
      cards: [
        {
          title: 'Patients List',
          desc: 'View medical files and charts of assigned patients',
          href: '/patients',
          icon: Users,
          stat: '24 patients',
        },
        {
          title: 'Program de lucru',
          desc: 'Setează zilele și orele disponibile pentru consultații',
          href: '/schedule',
          icon: Clock,
          stat: 'Program săptămânal',
        },
        {
          title: 'Agenda programărilor',
          desc: 'Vezi programările și intră în consultațiile online',
          href: '/schedule/appointments',
          icon: Calendar,
          stat: 'Programări',
        },
        {
          title: 'Consultations',
          desc: 'Active medical reports and follow-up orders',
          href: '/consultations',
          icon: Stethoscope,
          stat: '3 pending',
        },
      ],
    },
    admin: {
      badgeColor: 'bg-purple-50 text-purple-700 border-purple-200',
      greeting: `Welcome to the Administration Console, ${user?.name || user?.email}!`,
      description: 'Oversee hospital wards, healthcare staff accounts, and hospital telemetry.',
      cards: [
        {
          title: 'User Management',
          desc: 'Manage doctor, medical staff, and patient credentials',
          href: '/admin/users',
          icon: Users,
          stat: '142 accounts',
        },
        {
          title: 'Clinics & Departments',
          desc: 'Cardiology, Neurology, Pediatrics, etc.',
          href: '/admin/departments',
          icon: Building2,
          stat: '8 departments',
        },
        {
          title: 'System Analytics',
          desc: 'Hospital traffic, throughput, and system health',
          href: '/admin/analytics',
          icon: BarChart3,
          stat: '99.8% uptime',
        },
      ],
    },
  }

  const current = roleConfigs[role]

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${current.badgeColor}`}>
                {role} account
              </span>
              <span className="text-xs text-slate-400 font-medium">Verified Profile</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {current.greeting}
            </h1>
            <p className="text-sm text-slate-500 max-w-xl leading-relaxed">
              {current.description}
            </p>
          </div>

          <div className="flex items-center gap-3 bg-slate-50 px-4 py-3 rounded-xl border border-slate-200/70">
            <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <User className="h-5 w-5" />
            </div>
            <div className="text-xs">
              <span className="text-slate-400 block font-medium">Logged in as</span>
              <span className="font-semibold text-slate-800">{user?.email}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Role-specific Navigation Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {role.charAt(0).toUpperCase() + role.slice(1)} Sections
          </h2>
          <span className="text-xs text-slate-400 font-medium">Customized for your access level</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {current.cards.map((card) => {
            const Icon = card.icon
            return (
              <Link
                key={card.title}
                to={card.href}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="h-10 w-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                      {card.stat}
                    </span>
                  </div>
                  <h3 className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {card.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-emerald-600">
                  <span>Open section</span>
                  <ArrowRight className="h-3.5 w-3.5 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            )
          })}
        </div>
      </div>

      {/* Session Details */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-600" /> Active Session Telemetry
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 block font-medium">Assigned Role</span>
            <span className="font-semibold text-slate-800 capitalize">{role}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 block font-medium">Authenticated Email</span>
            <span className="font-semibold text-slate-800">{user?.email}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <span className="text-slate-400 block font-medium">Security Token</span>
            <code className="text-[10px] text-slate-600 break-all block mt-0.5">{token || 'mock-jwt-active'}</code>
          </div>
        </div>
      </div>
    </div>
  )
}
