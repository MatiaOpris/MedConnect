import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from '../features/auth/context/AuthContext'
import { RegisterPage } from '../features/auth/pages/RegisterPage'
import { RegisterDoctorPage } from '../features/auth/pages/RegisterDoctorPage'
import { registerDoctorSchema } from '../features/auth/schemas/authSchemas'

function renderPage(route = '/register/doctor') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AuthProvider>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/doctor" element={<RegisterDoctorPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
    </QueryClientProvider>
  )
}

async function fillValidForm(user: ReturnType<typeof userEvent.setup>, email = 'new.doctor@example.com') {
  await user.type(screen.getByLabelText(/First name/i), 'Maria')
  await user.type(screen.getByLabelText(/Last name/i), 'Ionescu')
  await user.type(screen.getByLabelText(/Email address/i), email)
  await user.type(screen.getByLabelText(/^Password/i), 'Secret123')
  await user.type(screen.getByLabelText(/Confirm password/i, { selector: 'input' }), 'Secret123')
  await user.type(screen.getByLabelText(/Clinică \/ cabinet/i), 'Clinica Nord')
  await user.type(screen.getByLabelText(/^Oraș/i), 'Cluj-Napoca')
  await user.type(screen.getByLabelText(/Ani de experiență/i), '8')
  await user.type(screen.getByLabelText(/Tarif consultație/i), '200')
  await user.click(await screen.findByLabelText('Cardiologie'))
  await user.click(screen.getByLabelText(/I consent/i))
}

describe('Doctor registration (#135)', () => {
  it('opens the dedicated doctor route from the patient form', async () => {
    renderPage('/register')

    await userEvent.click(screen.getByRole('button', { name: 'Medic' }))

    expect(await screen.findByLabelText(/Clinică \/ cabinet/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Medic' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows the errors when the form is empty', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByLabelText('Cardiologie')
    await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))

    expect(await screen.findByText('Email address is required')).toBeInTheDocument()
    expect(await screen.findByText('Enter the name of your clinic or cabinet.')).toBeInTheDocument()
    expect(await screen.findByText('Select at least one specialty.')).toBeInTheDocument()
  })

  it('sends the request and shows that the account waits for approval', async () => {
    const user = userEvent.setup()
    let sent: Record<string, unknown> | undefined
    server.use(
      http.post('/api/auth/register/doctor', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ user: { id: 'u1', email: 'x', role: 'doctor' }, token: 't' }, { status: 201 })
      })
    )
    renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))

    expect(await screen.findByText(/în așteptarea aprobării administratorului/i)).toBeInTheDocument()
    expect(localStorage.getItem('medconnect_auth')).toBeNull()
    expect(screen.queryByLabelText(/Email address/i)).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Autentificare' }))
    expect(screen.getByText('Login page')).toBeInTheDocument()
    expect(sent).toMatchObject({
      role: 'DOCTOR',
      clinicName: 'Clinica Nord',
      city: 'Cluj-Napoca',
      experienceYears: 8,
      consultationFee: 200,
      specialtyIds: ['spec-1'],
    })
    // the confirmation field is only for the form
    expect(sent).not.toHaveProperty('confirmPassword')
  })

  it('shows the message of the API when the email is taken', async () => {
    const user = userEvent.setup()
    renderPage()

    await fillValidForm(user, 'existing@medconnect.org')
    await user.click(screen.getByRole('button', { name: 'Înregistrează-te ca medic' }))

    expect(await screen.findByText(/already exists/i)).toBeInTheDocument()
  })
})

describe('registerDoctorSchema', () => {
  const valid = {
    firstName: 'Maria',
    lastName: 'Ionescu',
    email: 'maria@example.com',
    password: 'Secret123',
    confirmPassword: 'Secret123',
    gdprConsent: true,
    clinicName: 'Clinica Nord',
    city: 'Cluj',
    experienceYears: '5',
    consultationFee: '150',
    specialtyIds: ['spec-1'],
  }

  it('turns the numbers from the inputs into real numbers', () => {
    expect(registerDoctorSchema.parse(valid)).toMatchObject({ experienceYears: 5, consultationFee: 150 })
  })

  it('needs at least one specialty, matching passwords and non negative numbers', () => {
    expect(registerDoctorSchema.safeParse({ ...valid, specialtyIds: [] }).success).toBe(false)
    expect(registerDoctorSchema.safeParse({ ...valid, confirmPassword: 'Other123' }).success).toBe(false)
    expect(registerDoctorSchema.safeParse({ ...valid, experienceYears: '-1' }).success).toBe(false)
    expect(registerDoctorSchema.safeParse({ ...valid, consultationFee: '-5' }).success).toBe(false)
  })
})
