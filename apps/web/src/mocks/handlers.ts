import { http, HttpResponse, delay } from 'msw'

interface MockUserRecord {
  id: string
  email: string
  password: string
  name: string
  role: 'patient' | 'doctor' | 'admin'
}

const DEFAULT_USERS: MockUserRecord[] = [
  {
    id: 'user-patient-1',
    email: 'patient@medconnect.org',
    password: 'ValidPassword123',
    name: 'Sarah Connor',
    role: 'patient',
  },
  {
    id: 'user-doctor-1',
    email: 'doctor@medconnect.org',
    password: 'ValidPassword123',
    name: 'Dr. Gregory House',
    role: 'doctor',
  },
  {
    id: 'user-admin-1',
    email: 'admin@medconnect.org',
    password: 'ValidPassword123',
    name: 'Admin Hospital',
    role: 'admin',
  },
]

const MOCK_STORAGE_KEY = 'medconnect_mock_db_users'

function getMockUsers(): MockUserRecord[] {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(MOCK_STORAGE_KEY) : null
    if (raw) {
      const parsed = JSON.parse(raw) as MockUserRecord[]
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed
      }
    }
  } catch {
    // fallback
  }
  return [...DEFAULT_USERS]
}

function saveMockUser(user: MockUserRecord) {
  try {
    const users = getMockUsers()
    users.push(user)
    if (typeof window !== 'undefined') {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(users))
    }
  } catch {
    // fallback
  }
}

export const handlers = [
  // Mock Specialties (Team Matia)
  http.get('/api/specialties', () => {
    return HttpResponse.json([
      { id: 'spec-1', name: 'Cardiologie', description: 'Diagnostic cardiovascular' },
      { id: 'spec-2', name: 'Dermatologie', description: 'Boli de piele și alergii cutanate' },
      { id: 'spec-3', name: 'Neurologie', description: 'Afecțiuni ale sistemului nervos' },
      { id: 'spec-4', name: 'Pediatrie', description: 'Sănătate copii' },
    ])
  }),

  // Mock Doctor Search (Team Matia)
  http.get('/api/doctors/search', () => {
    return HttpResponse.json({
      data: [
        {
          id: 'doc-1',
          clinicName: 'CardioMed Center',
          city: 'București',
          experienceYears: 12,
          consultationFee: 250,
          user: { firstName: 'Andrei', lastName: 'Popescu', email: 'dr.popescu@medconnect.local' },
          specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
          consultationTypes: [
            { type: 'IN_PERSON', durationMinutes: 30, price: 250 },
            { type: 'ONLINE', durationMinutes: 20, price: 180 },
          ],
        },
      ],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    })
  }),

  // Mock Auth Me (Team Matia)
  http.get('/api/auth/me', () => {
    return HttpResponse.json({
      user: {
        id: 'patient-1',
        email: 'pacient@medconnect.local',
        firstName: 'Ioan',
        lastName: 'Popa',
        role: 'PATIENT',
        gdprConsent: true,
      },
    })
  }),

  // Login (Sprint 1 - Issue #4)
  http.post('/api/auth/login', async ({ request }) => {
    await delay(200)
    const body = (await request.json()) as { email?: string; password?: string }

    if (!body?.email || !body?.password) {
      return HttpResponse.json(
        { message: 'Incomplete login credentials provided.' },
        { status: 400 }
      )
    }

    const normalizedEmail = body.email.trim().toLowerCase()
    const users = getMockUsers()
    const existingUser = users.find((u) => u.email.toLowerCase() === normalizedEmail)

    if (!existingUser) {
      return HttpResponse.json(
        { message: 'Invalid email or password. No account found with this email address.' },
        { status: 401 }
      )
    }

    if (existingUser.password !== body.password) {
      return HttpResponse.json(
        { message: 'Invalid email or password. The password you entered is incorrect.' },
        { status: 401 }
      )
    }

    return HttpResponse.json(
      {
        user: {
          id: existingUser.id,
          email: existingUser.email,
          name: existingUser.name,
          role: existingUser.role,
        },
        token: `mock-jwt-token-${existingUser.id}-${Date.now()}`,
      },
      { status: 200 }
    )
  }),

  // Register (Sprint 1 - Issue #4)
  http.post('/api/auth/register', async ({ request }) => {
    await delay(200)
    const body = (await request.json()) as { email?: string; password?: string }

    if (!body?.email || !body?.password) {
      return HttpResponse.json(
        { message: 'Email and password are required.' },
        { status: 400 }
      )
    }

    const normalizedEmail = body.email.trim().toLowerCase()
    const users = getMockUsers()
    const alreadyExists = users.some((u) => u.email.toLowerCase() === normalizedEmail)

    if (alreadyExists || normalizedEmail === 'existing@medconnect.org') {
      return HttpResponse.json(
        { message: 'An account with this email address already exists in the system.' },
        { status: 409 }
      )
    }

    const newUser: MockUserRecord = {
      id: `user-${Date.now()}`,
      email: body.email.trim(),
      password: body.password,
      name: body.email.split('@')[0],
      role: 'patient',
    }

    saveMockUser(newUser)

    return HttpResponse.json(
      {
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          role: newUser.role,
        },
        token: `mock-jwt-token-new-${Date.now()}`,
      },
      { status: 201 }
    )
  }),

  // Forgot password (Sprint 1 - Issue #4)
  http.post('/api/auth/forgot-password', async ({ request }) => {
    await delay(200)
    const body = (await request.json()) as { email?: string }

    if (!body?.email) {
      return HttpResponse.json(
        { message: 'Email address is required.' },
        { status: 400 }
      )
    }

    return HttpResponse.json(
      {
        message:
          'If an account exists with this email, password reset instructions have been sent.',
      },
      { status: 200 }
    )
  }),

  // Reset password (Sprint 1 - Issue #4)
  http.post('/api/auth/reset-password', async ({ request }) => {
    await delay(200)
    const body = (await request.json()) as { token?: string; password?: string }

    if (body.token === 'invalid-token') {
      return HttpResponse.json(
        { message: 'The password reset link is invalid or has expired.' },
        { status: 400 }
      )
    }

    return HttpResponse.json(
      {
        message: 'Your password has been reset successfully. You can now sign in.',
      },
      { status: 200 }
    )
  }),
]
