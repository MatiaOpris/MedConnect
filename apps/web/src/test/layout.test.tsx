import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider, useAuth } from '../features/auth/context/AuthContext'
import { AppLayout } from '../components/layout/AppLayout'
import type { UserRole } from '../features/auth/types/auth'
import React, { useEffect } from 'react'

function TestLayoutWrapper({ initialRole = 'patient', initialRoute = '/dashboard' }: { initialRole?: UserRole; initialRoute?: string }) {
  const RoleSetter: React.FC<{ role: UserRole }> = ({ role }) => {
    const { login } = useAuth()
    useEffect(() => {
      login({
        user: { id: 'u1', email: `${role}@medconnect.org`, name: 'Tester', role },
        token: 'token-123',
      })
    }, [role])
    return null
  }

  return (
    <AuthProvider>
      <RoleSetter role={initialRole} />
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<div data-testid="dashboard-content">Dashboard View</div>} />
            <Route path="/appointments" element={<div data-testid="appointments-content">Appointments View</div>} />
            <Route path="/patients" element={<div data-testid="patients-content">Patients View</div>} />
            <Route path="/admin/users" element={<div data-testid="admin-users-content">Admin Users View</div>} />
          </Route>
          <Route path="/login" element={<div data-testid="login-page">Login Page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
}

describe('General Layout & Role-Based Navigation - Sprint 1 (Issue #78)', () => {
  it('renders header, brand name, and container correctly', () => {
    render(<TestLayoutWrapper initialRole="patient" />)

    expect(screen.getAllByText('MedConnect')[0]).toBeInTheDocument()
    expect(screen.getByText('Healthcare Portal')).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByTestId('dashboard-content')).toBeInTheDocument()
    expect(screen.getByText(/Medical Portal System/i)).toBeInTheDocument()
  })

  it('renders patient navigation links when logged-in role is patient', () => {
    render(<TestLayoutWrapper initialRole="patient" />)

    const nav = screen.getByRole('navigation', { name: 'Main Navigation' })
    expect(nav).toHaveTextContent('My Appointments')
    expect(nav).toHaveTextContent('Medical Records')
    expect(nav).toHaveTextContent('Prescriptions')
    expect(nav).not.toHaveTextContent('Patients List')
    expect(nav).not.toHaveTextContent('User Management')
  })

  it('renders doctor navigation links when logged-in role is doctor', () => {
    render(<TestLayoutWrapper initialRole="doctor" />)

    const nav = screen.getByRole('navigation', { name: 'Main Navigation' })
    expect(nav).toHaveTextContent('Patients List')
    expect(nav).toHaveTextContent('Program de lucru')
    expect(nav).toHaveTextContent('Consultations')
    expect(nav).not.toHaveTextContent('My Appointments')
    expect(nav).not.toHaveTextContent('User Management')
  })

  it('renders admin navigation links when logged-in role is admin', () => {
    render(<TestLayoutWrapper initialRole="admin" />)

    const nav = screen.getByRole('navigation', { name: 'Main Navigation' })
    expect(nav).toHaveTextContent('User Management')
    expect(nav).toHaveTextContent('Clinics & Departments')
    expect(nav).toHaveTextContent('System Analytics')
    expect(nav).not.toHaveTextContent('My Appointments')
    expect(nav).not.toHaveTextContent('Patients List')
  })

  it('displays read-only role badge in header according to role', () => {
    const { unmount } = render(<TestLayoutWrapper initialRole="patient" />)
    expect(screen.getAllByText(/^patient$/i)[0]).toBeInTheDocument()
    unmount()

    render(<TestLayoutWrapper initialRole="doctor" />)
    expect(screen.getAllByText(/^doctor$/i)[0]).toBeInTheDocument()
  })

  it('toggles mobile navigation drawer on hamburger click', async () => {
    const user = userEvent.setup()
    render(<TestLayoutWrapper initialRole="patient" />)

    expect(screen.queryByTestId('mobile-nav')).not.toBeInTheDocument()

    const menuButton = screen.getByRole('button', { name: /Open menu/i })
    await user.click(menuButton)

    expect(screen.getByTestId('mobile-nav')).toBeInTheDocument()

    const closeButton = screen.getByRole('button', { name: /Close menu/i })
    await user.click(closeButton)

    expect(screen.queryByTestId('mobile-nav')).not.toBeInTheDocument()
  })

  it('signs out user when clicking Sign out button and redirects to /login', async () => {
    const user = userEvent.setup()
    render(<TestLayoutWrapper initialRole="patient" />)

    const signOutBtn = screen.getByRole('button', { name: /^Sign out$/i })
    await user.click(signOutBtn)

    expect(screen.getByTestId('login-page')).toBeInTheDocument()
  })
})
