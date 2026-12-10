import type { UserRole } from '../../features/auth/types/auth'
import {
  LayoutDashboard,
  ShieldCheck,
  Calendar,
  FileText,
  Pill,
  Users,
  Clock,
  Stethoscope,
  Building2,
  BarChart3,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  badge?: string
}

export const navigationByRole: Record<UserRole, NavItem[]> = {
  patient: [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'My Appointments', href: '/appointments', icon: Calendar },
    { label: 'Medical Records', href: '/records', icon: FileText },
    { label: 'Prescriptions', href: '/prescriptions', icon: Pill },
  ],
  doctor: [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Patients List', href: '/patients', icon: Users },
    { label: 'Program de lucru', href: '/schedule', icon: Clock },
    { label: 'Agenda programărilor', href: '/schedule/appointments', icon: Calendar },
    { label: 'Consultations', href: '/consultations', icon: Stethoscope },
  ],
  admin: [
    { label: 'Panou Admin', href: '/admin', icon: ShieldCheck },
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'User Management', href: '/admin/users', icon: Users },
    { label: 'Clinics & Departments', href: '/admin/departments', icon: Building2 },
    { label: 'System Analytics', href: '/admin/analytics', icon: BarChart3 },
  ],
}
