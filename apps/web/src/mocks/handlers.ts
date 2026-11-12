import { http, HttpResponse, delay } from 'msw'
import { DayOfWeek, registerPatientSchema, updateProfileSchema, updateWeeklyScheduleSchema, type WeeklyScheduleSlot } from '@medconnect/shared'
import { AppointmentStatus, ConsultationType, registerPatientSchema, updateProfileSchema } from '@medconnect/shared'
import type { PatientAppointment } from '../features/appointments/patientAppointments'

interface MockUserRecord {
  id: string
  email: string
  password: string
  name: string
  firstName?: string
  lastName?: string
  phoneNumber?: string | null
  gdprConsent?: boolean
  role: 'patient' | 'doctor' | 'admin'
  weeklySchedule?: WeeklyScheduleSlot[]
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
    const index = users.findIndex(({ id }) => id === user.id)
    if (index === -1) users.push(user)
    else users[index] = user
    if (typeof window !== 'undefined') {
      localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(users))
    }
  } catch {
    // fallback
  }
}

function getSignedInMockUser(request: Request) {
  const token = request.headers.get('Authorization')
  return getMockUsers().find(({ id }) => {
    const prefix = `Bearer mock-jwt-token-${id}-`
    return token?.startsWith(prefix) && /^\d+$/.test(token.slice(prefix.length))
  })
}

function contactProfile(user: MockUserRecord) {
  const [firstName, ...lastName] = user.name.split(' ')
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName ?? firstName,
    lastName: user.lastName ?? lastName.join(' '),
    phoneNumber: user.phoneNumber ?? null,
  }
}

const MOCK_DOCTOR = {
  id: 'doc-1',
  clinicName: 'CardioMed Center',
  city: 'București',
  experienceYears: 12,
  consultationFee: 250,
  bio: 'Medic cardiolog cu experiență în evaluarea și monitorizarea afecțiunilor cardiovasculare.',
  user: { firstName: 'Andrei', lastName: 'Popescu', email: 'dr.popescu@medconnect.local' },
  specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
  consultationTypes: [
    { type: 'ONLINE', durationMinutes: 20, price: 180 },
    { type: 'IN_PERSON', durationMinutes: 30, price: 250 },
  ],
}

export const handlers = [
  http.get('/api/doctors/me/weekly-schedule', ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentifică-te pentru a vedea programul.' }, { status: 401 })
    if (user.role !== 'doctor') return HttpResponse.json({ message: 'Doar medicii pot accesa programul de lucru.' }, { status: 403 })
    return HttpResponse.json(user.weeklySchedule ?? [])
  }),

  http.put('/api/doctors/me/weekly-schedule', async ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentifică-te pentru a edita programul.' }, { status: 401 })
    if (user.role !== 'doctor') return HttpResponse.json({ message: 'Doar medicii pot edita programul de lucru.' }, { status: 403 })
    const result = updateWeeklyScheduleSchema.safeParse(await request.json())
    if (!result.success) {
      return HttpResponse.json({
        message: result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
      }, { status: 400 })
    }

    const days = Object.values(DayOfWeek)
    const weeklySchedule = result.data.slots.sort((a, b) =>
      days.indexOf(a.dayOfWeek) - days.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
    saveMockUser({ ...user, weeklySchedule })
    return HttpResponse.json(weeklySchedule)
  http.get('/api/appointments/my-patient', ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
    if (user.role !== 'patient') return HttpResponse.json({ message: 'Acces restricționat pacienților.' }, { status: 403 })
    if (user.id !== 'user-patient-1') return HttpResponse.json([])

    const now = Date.now()
    const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString()
    const doctor = { user: { firstName: 'Mara', lastName: 'Ionescu' } }
    const specialty = { name: 'Dermatologie' }
    const appointments: PatientAppointment[] = [
      {
        id: 'demo-pending', doctor, specialty, type: ConsultationType.ONLINE, status: AppointmentStatus.PENDING,
        startTime: at(1440), endTime: at(1460), videoRoomUrl: null, consultationNote: null,
      },
      {
        id: 'demo-confirmed', doctor, specialty, type: ConsultationType.ONLINE, status: AppointmentStatus.CONFIRMED,
        startTime: at(-5), endTime: at(15), videoRoomUrl: 'https://medconnect.daily.co/demo-consultatie', consultationNote: null,
      },
      {
        id: 'demo-completed', doctor, specialty, type: ConsultationType.IN_PERSON, status: AppointmentStatus.COMPLETED,
        startTime: at(-2880), endTime: at(-2850), videoRoomUrl: null,
        consultationNote: { recommendations: 'Revino la control la data stabilită împreună cu medicul.' },
      },
    ]
    return HttpResponse.json(appointments)
  }),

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
      data: [MOCK_DOCTOR],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    })
  }),

  http.get('/api/doctors/:id', ({ params }) => {
    if (params.id === MOCK_DOCTOR.id) return HttpResponse.json(MOCK_DOCTOR)
    return HttpResponse.json({ message: 'Profilul medicului nu a fost găsit.' }, { status: 404 })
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
  http.post('/api/auth/register/patient', async ({ request }) => {
    await delay(200)
    const result = registerPatientSchema.safeParse(await request.json())

    if (!result.success) {
      return HttpResponse.json(
        { message: result.error.issues[0].message },
        { status: 400 }
      )
    }

    const body = result.data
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
      id: `user-${crypto.randomUUID()}`,
      email: body.email.trim(),
      password: body.password,
      name: `${body.firstName} ${body.lastName}`,
      firstName: body.firstName,
      lastName: body.lastName,
      gdprConsent: body.gdprConsent,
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
        token: `mock-jwt-token-${newUser.id}-${Date.now()}`,
      },
      { status: 201 }
    )
  }),

  http.post('/api/auth/logout', () => HttpResponse.json({ message: 'Signed out.' })),

  http.get('/api/users/profile', ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Sign in to view your profile.' }, { status: 401 })
    return HttpResponse.json(contactProfile(user))
  }),

  http.put('/api/users/profile', async ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Sign in to update your profile.' }, { status: 401 })
    const result = updateProfileSchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })

    const profile = { ...contactProfile(user), ...result.data }
    saveMockUser({ ...user, ...profile, name: `${profile.firstName} ${profile.lastName}` })
    return HttpResponse.json(profile)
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
