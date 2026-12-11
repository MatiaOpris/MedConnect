import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '../features/auth/context/AuthContext'
import { LoginPage } from '../features/auth/pages/LoginPage'
import { RegisterPage } from '../features/auth/pages/RegisterPage'
import { RegisterDoctorPage } from '../features/auth/pages/RegisterDoctorPage'
import { ForgotPasswordPage } from '../features/auth/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '../features/auth/pages/ResetPasswordPage'

function renderWithProviders(ui: React.ReactElement, { route = '/' } = {}) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthProvider>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/doctor" element={<RegisterDoctorPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/dashboard" element={<div data-testid="dashboard-page">Dashboard</div>} />
          <Route path="*" element={ui} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
    </QueryClientProvider>
  )
}

describe('Authentication Flow - Sprint 1 (Issue #4)', () => {
  describe('Login Screen (#4 Sub-task)', () => {
    it('renders login form properly', () => {
      renderWithProviders(<LoginPage />, { route: '/login' })

      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
      expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /^Sign in$/i })).toBeInTheDocument()
    })

    it('validates required fields on empty submit', async () => {
      const user = userEvent.setup()
      renderWithProviders(<LoginPage />, { route: '/login' })

      await user.click(screen.getByRole('button', { name: /^Sign in$/i }))

      expect(await screen.findByText('Email address is required')).toBeInTheDocument()
      expect(await screen.findByText('Password is required')).toBeInTheDocument()
    })

    it('shows error on non-existent email', async () => {
      const user = userEvent.setup()
      renderWithProviders(<LoginPage />, { route: '/login' })

      await user.type(screen.getByLabelText(/Email address/i), 'unknown@medconnect.org')
      await user.type(screen.getByLabelText(/^Password/i), 'WrongPassword123')
      await user.click(screen.getByRole('button', { name: /^Sign in$/i }))

      expect(
        await screen.findByText(/No account found with this email address/i)
      ).toBeInTheDocument()
    })

    it('shows error when password does not match registered user', async () => {
      const user = userEvent.setup()
      renderWithProviders(<LoginPage />, { route: '/login' })

      // patient@medconnect.org is a known user, but password here is wrong
      await user.type(screen.getByLabelText(/Email address/i), 'patient@medconnect.org')
      await user.type(screen.getByLabelText(/^Password/i), 'IncorrectPass123')
      await user.click(screen.getByRole('button', { name: /^Sign in$/i }))

      expect(
        await screen.findByText(/The password you entered is incorrect/i)
      ).toBeInTheDocument()
    })

    it('logs in successfully and redirects to dashboard with valid credentials', async () => {
      const user = userEvent.setup()
      renderWithProviders(<LoginPage />, { route: '/login' })

      await user.type(screen.getByLabelText(/Email address/i), 'patient@medconnect.org')
      await user.type(screen.getByLabelText(/^Password/i), 'ValidPassword123')
      await user.click(screen.getByRole('button', { name: /^Sign in$/i }))

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-page')).toBeInTheDocument()
      })
    })
  })

  describe('Registration Screen (#4 Sub-task)', () => {
    async function fillValidRegistration(user: ReturnType<typeof userEvent.setup>, email: string) {
      await user.type(screen.getByLabelText(/First name/i), 'Ana')
      await user.type(screen.getByLabelText(/Last name/i), 'Pop')
      await user.type(screen.getByLabelText(/Email address/i), email)
      await user.type(screen.getByLabelText(/^Password/i, { selector: 'input' }), 'NewValidPassword1')
      await user.type(screen.getByLabelText(/Confirm password/i, { selector: 'input' }), 'NewValidPassword1')
    }

    async function fillDoctorRegistration(user: ReturnType<typeof userEvent.setup>, email: string) {
      await user.click(screen.getByRole('button', { name: 'Medic' }))
      await user.click(await screen.findByRole('checkbox', { name: 'Cardiologie' }))
      await fillValidRegistration(user, email)
      await user.type(screen.getByLabelText('Clinică / cabinet', { exact: false }), 'Clinica Centrală')
      await user.type(screen.getByLabelText('Oraș', { exact: false }), 'Cluj-Napoca')
      await user.type(screen.getByLabelText('Ani de experiență', { exact: false }), '8')
      await user.type(screen.getByLabelText('Tarif consultație (lei)', { exact: false }), '200.50')
      await user.click(screen.getByRole('checkbox', { name: /I consent/i }))
    }

    it('sends professional data to the doctor endpoint and shows the pending approval state', async () => {
      const submitted = vi.fn()
      server.use(http.post('/api/auth/register/doctor', async ({ request }) => {
        submitted(await request.json())
        return HttpResponse.json({
          user: { id: 'new-doctor', firstName: 'Ana', lastName: 'Pop', email: 'new.doctor@medconnect.org', role: 'DOCTOR' },
        }, { status: 201 })
      }))
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })
      await fillDoctorRegistration(user, 'new.doctor@medconnect.org')
      await user.click(screen.getByRole('checkbox', { name: 'Dermatologie' }))
      expect(screen.getByText(/Contul de medic necesită aprobarea administratorului/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))
      expect(await screen.findByText(/Contul tău de medic a fost creat și este în așteptarea aprobării/)).toBeInTheDocument()
      expect(submitted).toHaveBeenCalledTimes(1)
      expect(submitted).toHaveBeenCalledWith({
        firstName: 'Ana', lastName: 'Pop', email: 'new.doctor@medconnect.org', password: 'NewValidPassword1',
        gdprConsent: true, role: 'DOCTOR', specialtyIds: ['spec-1', 'spec-2'],
        clinicName: 'Clinica Centrală', city: 'Cluj-Napoca', experienceYears: 8, consultationFee: 200.5,
      })
      expect(localStorage.getItem('medconnect_auth')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Înregistrează-te ca medic' })).not.toBeInTheDocument()
      expect(screen.queryByRole('group', { name: 'Tipul contului' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText(/First name/i)).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Clinică / cabinet', { exact: false })).not.toBeInTheDocument()
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
      expect(screen.queryByTestId('dashboard-page')).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Continuă către contul tău' })).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Panou medic' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Autentificare' })).toHaveAttribute('href', '/login')
    })

    it('blocks invalid professional fields and missing consent before sending a doctor request', async () => {
      const submitted = vi.fn()
      server.use(http.post('/api/auth/register/doctor', () => {
        submitted()
        return HttpResponse.json({}, { status: 500 })
      }))
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })
      await fillDoctorRegistration(user, 'invalid.doctor@medconnect.org')
      await user.click(screen.getByRole('checkbox', { name: 'Cardiologie' }))
      await user.click(screen.getByRole('checkbox', { name: /I consent/i }))
      await user.clear(screen.getByLabelText('Clinică / cabinet', { exact: false }))
      await user.clear(screen.getByLabelText('Oraș', { exact: false }))
      const experience = screen.getByLabelText('Ani de experiență', { exact: false })
      await user.clear(experience)
      await user.type(experience, '-1')
      const fee = screen.getByLabelText('Tarif consultație (lei)', { exact: false })
      await user.clear(fee)
      await user.type(fee, '-20')
      await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))
      expect(await screen.findByText('Select at least one specialty.')).toBeInTheDocument()
      expect(screen.getByText('Enter the name of your clinic or cabinet.')).toBeInTheDocument()
      expect(screen.getByText('Enter your city.')).toBeInTheDocument()
      expect(screen.getByText('Experience cannot be negative.')).toBeInTheDocument()
      expect(screen.getByText('The fee cannot be negative.')).toBeInTheDocument()
      expect(screen.getByText('Select the checkbox to continue.')).toBeInTheDocument()
      expect(submitted).not.toHaveBeenCalled()
    })

    it('retries failed specialty loading and blocks submission when the catalog is empty', async () => {
      server.use(
        http.get('/api/specialties', () => new HttpResponse(null, { status: 500 }), { once: true }),
        http.get('/api/specialties', () => HttpResponse.json([])),
      )
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })
      await user.click(screen.getByRole('button', { name: 'Medic' }))
      expect(await screen.findByText('Specialitățile nu au putut fi încărcate.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Înregistrează-te ca medic' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Reîncearcă' }))
      expect(await screen.findByText('Nu există specialități disponibile momentan.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Înregistrează-te ca medic' })).toBeDisabled()
      await user.click(screen.getByRole('button', { name: 'Pacient' }))
      expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
      expect(screen.queryByLabelText('Clinică / cabinet', { exact: false })).not.toBeInTheDocument()
    })

    it('retains the doctor form after a duplicate email error and allows switching to patient registration', async () => {
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })
      await fillDoctorRegistration(user, 'existing@medconnect.org')
      await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))
      expect(await screen.findByText(/An account with this email address already exists/i)).toBeInTheDocument()
      expect(screen.getByLabelText('Clinică / cabinet', { exact: false })).toHaveValue('Clinica Centrală')
      await user.click(screen.getByRole('button', { name: 'Pacient' }))
      expect(screen.queryByText(/An account with this email address already exists/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText(/First name/i)).toHaveValue('Ana')
      expect(screen.getByRole('button', { name: 'Create account' })).toBeEnabled()
    })

    it('links to the privacy notice and blocks submission without consent', async () => {
      const submitRegistration = vi.fn()
      server.use(http.post('/api/auth/register/patient', () => {
        submitRegistration()
        return HttpResponse.json({}, { status: 500 })
      }))
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })
      const consent = screen.getByRole('checkbox', { name: /I consent/i })
      expect(consent).not.toBeChecked()
      expect(screen.getByRole('link', { name: 'privacy notice' })).toHaveAttribute('href', '/privacy')
      await fillValidRegistration(user, 'new.user@medconnect.org')
      await user.click(screen.getByRole('button', { name: /Create account/i }))
      expect(await screen.findByText('Select the checkbox to continue.')).toBeInTheDocument()
      expect(consent).toHaveAccessibleDescription(/Select the checkbox to continue/)
      expect(submitRegistration).not.toHaveBeenCalled()
    })

    it('validates password requirements and matching confirmation', async () => {
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })

      await user.type(screen.getByLabelText(/Email address/i), 'new@medconnect.org')
      await user.type(screen.getByLabelText(/^Password/i, { selector: 'input' }), 'short')
      await user.type(screen.getByLabelText(/Confirm password/i, { selector: 'input' }), 'different')
      await user.click(screen.getByRole('button', { name: /Create account/i }))

      expect(await screen.findByText(/Password must be at least 8 characters long/i)).toBeInTheDocument()
      expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument()
    })

    it('displays error when registering with existing email', async () => {
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })

      await fillValidRegistration(user, 'existing@medconnect.org')
      await user.click(screen.getByRole('checkbox', { name: /I consent/i }))
      await user.click(screen.getByRole('button', { name: /Create account/i }))

      expect(
        await screen.findByText(/An account with this email address already exists/i)
      ).toBeInTheDocument()
    })

    it('successfully registers and shows success state', async () => {
      const submitted = vi.fn()
      server.use(http.post('/api/auth/register/patient', async ({ request }) => {
        submitted(await request.json())
        return HttpResponse.json({
          user: { id: 'patient', firstName: 'Ana', lastName: 'Pop', email: 'new.user@medconnect.org', role: 'PATIENT' },
        }, { status: 201 })
      }))
      const user = userEvent.setup()
      renderWithProviders(<RegisterPage />, { route: '/register' })

      await fillValidRegistration(user, 'new.user@medconnect.org')
      await user.click(screen.getByRole('checkbox', { name: /I consent/i }))
      await user.click(screen.getByRole('button', { name: /Create account/i }))

      expect(
        await screen.findByText(/Your account has been created/i)
      ).toBeInTheDocument()
      expect(submitted).toHaveBeenCalledWith({
        firstName: 'Ana', lastName: 'Pop', email: 'new.user@medconnect.org', password: 'NewValidPassword1', gdprConsent: true,
      })
    })
  })

  describe('Password Reset Screens (#4 Sub-task)', () => {
    it('submits forgot password request and shows confirmation', async () => {
      const user = userEvent.setup()
      renderWithProviders(<ForgotPasswordPage />, { route: '/forgot-password' })

      await user.type(screen.getByLabelText(/Email address/i), 'user@medconnect.org')
      await user.click(screen.getByRole('button', { name: /Send reset instructions/i }))

      expect(
        await screen.findByText(/password reset instructions have been sent/i)
      ).toBeInTheDocument()
    })

    it('validates matching passwords on reset password screen', async () => {
      const user = userEvent.setup()
      renderWithProviders(<ResetPasswordPage />, { route: '/reset-password' })

      await user.type(screen.getByLabelText(/^New password/i), 'NewPassword123')
      await user.type(screen.getByLabelText(/Confirm new password/i), 'Different123')
      await user.click(screen.getByRole('button', { name: /Save new password/i }))

      expect(await screen.findByText(/Passwords do not match/i)).toBeInTheDocument()
    })

    it('resets password successfully when passwords match', async () => {
      const user = userEvent.setup()
      renderWithProviders(<ResetPasswordPage />, { route: '/reset-password' })

      await user.type(screen.getByLabelText(/^New password/i), 'NewPassword123')
      await user.type(screen.getByLabelText(/Confirm new password/i), 'NewPassword123')
      await user.click(screen.getByRole('button', { name: /Save new password/i }))

      expect(
        await screen.findByText(/Your password has been reset successfully/i)
      ).toBeInTheDocument()
    })
  })
})
