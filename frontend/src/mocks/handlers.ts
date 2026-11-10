import { http, HttpResponse, delay } from 'msw'
import type { UserRole } from '../features/auth/types/auth'

interface MockUserRecord {
  id: string
  email: string
  password: string
  name: string
  role: UserRole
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
  // Login
  http.post('/api/auth/login', async ({ request }) => {
    await delay(300)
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

    // Check if user exists
    if (!existingUser) {
      return HttpResponse.json(
        { message: 'Invalid email or password. No account found with this email address.' },
        { status: 401 }
      )
    }

    // Check password match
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

  // Register
  http.post('/api/auth/register', async ({ request }) => {
    await delay(300)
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

  // Forgot password
  http.post('/api/auth/forgot-password', async ({ request }) => {
    await delay(300)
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

  // Reset password
  http.post('/api/auth/reset-password', async ({ request }) => {
    await delay(300)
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
