import { http, HttpResponse, delay } from 'msw'
import { sortDoctorsByName } from '../features/doctors/doctorProfileApi'
import type { OwnDoctorProfile } from '../features/profile/doctorAccountApi'
import { createTimeOffHandlers } from './timeOffHandlers'
import { createConsultationNoteHandlers, patientAppointment } from './consultationNoteHandlers'
import type { DoctorBreak, DoctorLeave } from '../features/schedule/timeOffApi'
import type { SpecialtyItem } from '../features/doctors/doctorProfileApi'
import {
  AI_DISCLAIMER,
  aiTriageSchema,
  AppointmentStatus,
  ConsultationType,
  DayOfWeek,
  registerPatientSchema,
  registerDoctorSchema,
  updateProfileSchema,
  updateWeeklyScheduleSchema,
  updateDoctorProfileSchema,
  consultationTypeInputSchema,
  updateConsultationTypeSchema,
  createSpecialtySchema,
  updateSpecialtySchema,
  type WeeklyScheduleSlot,
} from '@medconnect/shared'

// The demo doctor (doc-1) sees the seeded demo appointments and those booked during the session.
const isDemoDoctorAppointment = ({ id }: { id: string }) => id.startsWith('demo-') || id.startsWith('booked-')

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
  doctorProfile?: OwnDoctorProfile
  breaks?: DoctorBreak[]
  leaves?: DoctorLeave[]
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
      return true
    }
  } catch {
    // fallback
  }
  return false
}

function getSignedInMockUser(request: Request) {
  const token = request.headers.get('Authorization')
  return getMockUsers().find(({ id }) => {
    const prefix = `Bearer mock-jwt-token-${id}-`
    return token?.startsWith(prefix) && /^\d+$/.test(token.slice(prefix.length))
  })
}

function getMockCookieSessionUser(request: Request) {
  const fromHeader = getSignedInMockUser(request)
  if (fromHeader) return fromHeader
  try {
    if (typeof window === 'undefined') return undefined
    const raw = localStorage.getItem('medconnect_auth')
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as { user?: { id?: string }; token?: string }
    const userId = parsed.user?.id
    const token = parsed.token
    if (!userId || !token) return undefined
    const prefix = `mock-jwt-token-${userId}-`
    if (!token.startsWith(prefix) || !/^\d+$/.test(token.slice(prefix.length))) return undefined
    return getMockUsers().find(({ id }) => id === userId)
  } catch {
    return undefined
  }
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

export const mockPendingDoctors = [
  {
    id: 'doc-pending-1',
    clinicName: 'NeuroConsult',
    city: 'Timișoara',
    experienceYears: 5,
    consultationFee: 220,
    approvalStatus: 'PENDING',
    bio: 'Medic neurolog în curs de aprobare a licenței.',
    user: {
      id: 'user-doc-3',
      firstName: 'Radu',
      lastName: 'Vasilescu',
      email: 'dr.vasilescu@medconnect.local',
      phoneNumber: '+40744556677',
    },
    specialties: [
      {
        specialty: {
          id: 'spec-3',
          name: 'Neurologie',
        },
      },
    ],
  },
]

export const MOCK_DOCTORS = [
  {
    id: 'doc-1',
    clinicName: 'CardioMed Center',
    city: 'București',
    experienceYears: 12,
    consultationFee: 250,
    bio: 'Medic cardiolog cu experiență în evaluarea și monitorizarea afecțiunilor cardiovasculare.',
    user: { firstName: 'Andrei', lastName: 'Popescu', email: 'dr.popescu@medconnect.local' },
    specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
    consultationTypes: [
      { type: 'ONLINE' as const, durationMinutes: 20, price: 180 },
      { type: 'IN_PERSON' as const, durationMinutes: 30, price: 250 },
    ],
    weeklySchedules: [
      { dayOfWeek: 'MONDAY' as const, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'TUESDAY' as const, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'WEDNESDAY' as const, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'THURSDAY' as const, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 'FRIDAY' as const, startTime: '09:00', endTime: '15:00' },
    ],
  },
  {
    id: 'doc-2',
    clinicName: 'DermaLife Clinic',
    city: 'Cluj-Napoca',
    experienceYears: 8,
    consultationFee: 200,
    bio: 'Medic specialist dermatolog, axat pe dermatologie clinică, estetică și leziuni pigmentare.',
    user: { firstName: 'Elena', lastName: 'Dumitrescu', email: 'dr.dumitrescu@medconnect.local' },
    specialties: [{ specialty: { id: 'spec-2', name: 'Dermatologie' } }],
    consultationTypes: [
      { type: 'ONLINE' as const, durationMinutes: 20, price: 160 },
      { type: 'IN_PERSON' as const, durationMinutes: 30, price: 200 },
    ],
    weeklySchedules: [
      { dayOfWeek: 'MONDAY' as const, startTime: '10:00', endTime: '18:00' },
      { dayOfWeek: 'WEDNESDAY' as const, startTime: '10:00', endTime: '18:00' },
      { dayOfWeek: 'FRIDAY' as const, startTime: '09:00', endTime: '14:00' },
    ],
  },
  {
    id: 'doc-3',
    clinicName: 'NeuroMed Center',
    city: 'Iași',
    experienceYears: 15,
    consultationFee: 280,
    bio: 'Medic primar neurologie cu competențe în electromiografie și patologii cerebrovasculare.',
    user: { firstName: 'Radu', lastName: 'Ionescu', email: 'dr.ionescu@medconnect.local' },
    specialties: [{ specialty: { id: 'spec-3', name: 'Neurologie' } }],
    consultationTypes: [
      { type: 'ONLINE' as const, durationMinutes: 25, price: 220 },
      { type: 'IN_PERSON' as const, durationMinutes: 40, price: 280 },
    ],
    weeklySchedules: [
      { dayOfWeek: 'TUESDAY' as const, startTime: '08:30', endTime: '16:30' },
      { dayOfWeek: 'THURSDAY' as const, startTime: '08:30', endTime: '16:30' },
    ],
  },
  {
    id: 'doc-4',
    clinicName: 'Clinica Copiilor',
    city: 'București',
    experienceYears: 10,
    consultationFee: 220,
    bio: 'Medic pediatru pasionat de îngrijirea pediatrică preventivă și dezvoltarea armonioasă a copilului.',
    user: { firstName: 'Ana', lastName: 'Vasilescu', email: 'dr.vasilescu@medconnect.local' },
    specialties: [{ specialty: { id: 'spec-4', name: 'Pediatrie' } }],
    consultationTypes: [
      { type: 'ONLINE' as const, durationMinutes: 20, price: 170 },
      { type: 'IN_PERSON' as const, durationMinutes: 30, price: 220 },
    ],
    weeklySchedules: [
      { dayOfWeek: 'MONDAY' as const, startTime: '09:00', endTime: '16:00' },
      { dayOfWeek: 'TUESDAY' as const, startTime: '09:00', endTime: '16:00' },
      { dayOfWeek: 'WEDNESDAY' as const, startTime: '09:00', endTime: '16:00' },
      { dayOfWeek: 'THURSDAY' as const, startTime: '09:00', endTime: '16:00' },
      { dayOfWeek: 'FRIDAY' as const, startTime: '09:00', endTime: '14:00' },
    ],
  },
]

export const MOCK_DOCTOR = MOCK_DOCTORS[0]

type MockAdminDoctor = typeof MOCK_DOCTORS[number] & { approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED' }
const initialAdminDoctors = (): MockAdminDoctor[] => [
  ...MOCK_DOCTORS.map((doctor) => ({ ...doctor, approvalStatus: 'APPROVED' as const })),
  ...mockPendingDoctors.map((doctor) => ({ ...MOCK_DOCTORS[2], ...doctor, approvalStatus: 'PENDING' as const })),
]
let adminDoctors = initialAdminDoctors()
export function resetMockAdminDoctors() { adminDoctors = structuredClone(initialAdminDoctors()) }
function adminAccessError(request: Request) {
  const user = getSignedInMockUser(request)
  if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
  if (user.role !== 'admin') return HttpResponse.json({ message: 'Acces restricționat administratorilor.' }, { status: 403 })
}

export interface MockAppointmentRecord {
  id: string
  patientId: string
  doctorId: string
  specialtyId: string
  type: 'ONLINE' | 'IN_PERSON'
  status: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'REJECTED' | 'COMPLETED'
  paymentStatus?: 'METHOD_REQUIRED' | 'AWAITING_APPROVAL' | 'PAYMENT_DUE_AT_CLINIC' | 'PROCESSING' | 'REQUIRES_ACTION' | 'PAID' | 'PAYMENT_FAILED' | 'REFUND_PENDING' | 'REFUNDED' | 'REFUND_FAILED' | 'NOT_CHARGED'
  startTime: string
  endTime: string
  price: number
  videoRoomUrl?: string
  cancellationReason?: string
  consultationNote?: { recommendations: string; diagnosis?: string; clinicalNotes?: string; aiSummary?: string | null; id?: string; appointmentId?: string; createdAt?: string; updatedAt?: string } | null
  doctor: typeof MOCK_DOCTORS[0]
  specialty: { id: string; name: string }
}

const INITIAL_MOCK_APPOINTMENTS: MockAppointmentRecord[] = [
  {
    id: 'app-1',
    patientId: 'user-patient-1',
    doctorId: 'doc-1',
    specialtyId: 'spec-1',
    type: 'ONLINE',
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    startTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 20 * 60 * 1000).toISOString(),
    price: 180,
    videoRoomUrl: 'https://medconnect.daily.co/medconnect-doc-1-room',
    doctor: MOCK_DOCTORS[0],
    specialty: { id: 'spec-1', name: 'Cardiologie' },
  },
  {
    id: 'app-2',
    patientId: 'user-patient-1',
    doctorId: 'doc-2',
    specialtyId: 'spec-2',
    type: 'IN_PERSON',
    status: 'PENDING',
    paymentStatus: 'PAYMENT_DUE_AT_CLINIC',
    startTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000).toISOString(),
    price: 200,
    doctor: MOCK_DOCTORS[1],
    specialty: { id: 'spec-2', name: 'Dermatologie' },
  },
]

const mockAppointmentTime = Date.now()
let activeAppointments: MockAppointmentRecord[] = [...INITIAL_MOCK_APPOINTMENTS, ...mockAppointments()]

export function resetMockAppointments() {
  activeAppointments = structuredClone([...INITIAL_MOCK_APPOINTMENTS, ...mockAppointments()])
}

function mockAppointments(): MockAppointmentRecord[] {
  const now = mockAppointmentTime
  const at = (minutes: number) => new Date(now + minutes * 60_000).toISOString()
  const base = INITIAL_MOCK_APPOINTMENTS[1]
  const doctor = { ...base.doctor, user: { ...base.doctor.user, firstName: 'Mara', lastName: 'Ionescu' } }
  return [
    {
      ...base, id: 'demo-pending', doctor, type: ConsultationType.ONLINE, status: AppointmentStatus.PENDING,
      startTime: at(1440), endTime: at(1460),
    },
    {
      ...base, id: 'demo-confirmed', doctor, type: ConsultationType.ONLINE, status: AppointmentStatus.CONFIRMED,
      paymentStatus: 'PAID',
      startTime: at(-5), endTime: at(15), videoRoomUrl: 'https://medconnect.daily.co/medconnect-demo-consultatie', consultationNote: null,
    },
    {
      ...base, id: 'demo-completed', doctor, type: ConsultationType.IN_PERSON, status: AppointmentStatus.COMPLETED,
      startTime: at(-2880), endTime: at(-2850),
      consultationNote: {
        diagnosis: 'Control de rutină',
        recommendations: 'Revino la control la data stabilită împreună cu medicul.',
        aiSummary: 'Consultația a fost un control de rutină. Revino la data stabilită împreună cu medicul.',
      },
    },
  ]
}

const SPECIALTIES_STORAGE_KEY = 'medconnect_mock_specialties'
const DEFAULT_SPECIALTIES: SpecialtyItem[] = [
  { id: 'spec-1', name: 'Cardiologie', description: 'Diagnostic cardiovascular' },
  { id: 'spec-2', name: 'Dermatologie', description: 'Boli de piele și alergii cutanate' },
  { id: 'spec-3', name: 'Neurologie', description: 'Afecțiuni ale sistemului nervos' },
  { id: 'spec-4', name: 'Pediatrie', description: 'Sănătate copii' },
]

function getMockDoctorContext(request: Request) {
  const user = getSignedInMockUser(request)
  if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
  if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 })
  const base = MOCK_DOCTORS[0]
  const profile: OwnDoctorProfile = user.doctorProfile ? { ...user.doctorProfile, user: contactProfile(user) } : {
    ...base,
    approvalStatus: 'APPROVED',
    user: contactProfile(user),
    consultationTypes: base.consultationTypes.map((consultation) => ({
      ...consultation,
      type: consultation.type === 'ONLINE' ? ConsultationType.ONLINE : ConsultationType.IN_PERSON,
      id: `${user.id}-${consultation.type}`,
    })),
  }
  return { user, profile }
}

function getMockSpecialties(): SpecialtyItem[] {
  try {
    const stored = localStorage.getItem(SPECIALTIES_STORAGE_KEY)
    if (stored) {
      const items = JSON.parse(stored) as SpecialtyItem[]
      if (Array.isArray(items) && items.every((item) => typeof item.id === 'string' && typeof item.name === 'string')) return items
    }
  } catch {
    // Use the initial catalog if browser storage is unavailable or invalid.
  }
  return [...DEFAULT_SPECIALTIES]
}

function withCurrentSpecialties(doctor: typeof adminDoctors[number]) {
  const catalog = getMockSpecialties()
  return {
    ...doctor,
    specialties: doctor.specialties.map(({ specialty }) => ({
      specialty: catalog.find(({ id }) => id === specialty.id) ?? specialty,
    })),
  }
}

export const handlers = [
  ...createTimeOffHandlers(getSignedInMockUser, saveMockUser),
  ...createConsultationNoteHandlers(getSignedInMockUser, () => activeAppointments),
  http.get('/api/doctors/me', ({ request }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    return HttpResponse.json(context.profile)
  }),

  http.patch('/api/doctors/me', async ({ request }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    const result = updateDoctorProfileSchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    const profile = { ...context.profile, ...result.data }
    saveMockUser({ ...context.user, doctorProfile: profile })
    return HttpResponse.json(profile)
  }),

  http.post('/api/doctors/me/specialties', async ({ request }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    const body = await request.json() as { specialtyId?: string }
    const specialty = getMockSpecialties().find(({ id }) => id === body.specialtyId)
    if (!specialty) return HttpResponse.json({ message: 'Specialitatea nu există.' }, { status: 404 })
    if (context.profile.specialties.some((item) => item.specialty.id === specialty.id)) {
      return HttpResponse.json({ message: 'Ai deja această specialitate.' }, { status: 409 })
    }
    const specialties = [...context.profile.specialties, { specialty }]
    saveMockUser({ ...context.user, doctorProfile: { ...context.profile, specialties } })
    return HttpResponse.json(specialties.map(({ specialty }) => specialty))
  }),

  http.delete('/api/doctors/me/specialties/:id', ({ request, params }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    const current = context.profile.specialties
    if (!current.some(({ specialty }) => specialty.id === params.id)) {
      return HttpResponse.json({ message: 'Specialitatea nu există în profil.' }, { status: 404 })
    }
    if (current.length <= 1) return HttpResponse.json({ message: 'Trebuie să păstrezi cel puțin o specialitate.' }, { status: 400 })
    const specialties = current.filter(({ specialty }) => specialty.id !== params.id)
    saveMockUser({ ...context.user, doctorProfile: { ...context.profile, specialties } })
    return HttpResponse.json(specialties.map(({ specialty }) => specialty))
  }),

  http.post('/api/doctors/me/consultation-types', async ({ request }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    const result = consultationTypeInputSchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    if (context.profile.consultationTypes.some(({ type }) => type === result.data.type)) {
      return HttpResponse.json({ message: 'Tipul de consultație există deja.' }, { status: 409 })
    }
    const consultation = { ...result.data, id: crypto.randomUUID() }
    saveMockUser({ ...context.user, doctorProfile: {
      ...context.profile, consultationTypes: [...context.profile.consultationTypes, consultation],
    } })
    return HttpResponse.json(consultation, { status: 201 })
  }),

  http.put('/api/doctors/me/consultation-types/:id', async ({ request, params }) => {
    const context = getMockDoctorContext(request)
    if (context instanceof HttpResponse) return context
    const result = updateConsultationTypeSchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    const existing = context.profile.consultationTypes.find(({ id }) => id === params.id)
    if (!existing) return HttpResponse.json({ message: 'Tipul de consultație nu există.' }, { status: 404 })
    const consultation = { ...existing, ...result.data }
    saveMockUser({ ...context.user, doctorProfile: {
      ...context.profile, consultationTypes: context.profile.consultationTypes.map((item) => item.id === existing.id ? consultation : item),
    } })
    return HttpResponse.json(consultation)
  }),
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
  }),

  http.get('/api/appointments/my-patient', ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
    if (user.role !== 'patient') return HttpResponse.json({ message: 'Acces restricționat pacienților.' }, { status: 403 })
    return HttpResponse.json(activeAppointments.filter(({ patientId }) => patientId === user.id).map(patientAppointment))
  }),
  http.get('/api/appointments/my-doctor', ({ request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
    if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 })
    const patient = { firstName: 'Sarah', lastName: 'Connor' }
    return HttpResponse.json(user.id === 'user-doctor-1'
      ? activeAppointments.filter(isDemoDoctorAppointment).map((appointment) => ({ ...appointment, patient }))
      : [])
  }),
  http.post('/api/appointments/:id/video-token', ({ request }) => {
    if (!getSignedInMockUser(request)) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
    return HttpResponse.json({ message: 'Videoconsultația reală necesită conectarea la API și Daily.' }, { status: 503 })
  }),

  ...(['confirm', 'reject', 'doctor-cancel', 'doctor-reschedule'] as const).map((action) => http.patch(`/api/appointments/:id/${action}`, async ({ params, request }) => {
    const user = getSignedInMockUser(request)
    if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 })
    if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 })
    const body = await request.json() as { reason?: unknown; startTime?: unknown }
    if (body.reason !== undefined && typeof body.reason !== 'string') {
      return HttpResponse.json({ message: 'Motivul trebuie să fie un text.' }, { status: 400 })
    }
    if (action === 'doctor-reschedule' && (typeof body.startTime !== 'string' || Number.isNaN(Date.parse(body.startTime)))) {
      return HttpResponse.json({ message: 'Data programării este invalidă.' }, { status: 400 })
    }
    await delay(150)
    const appointment = activeAppointments.find(({ id }) => id === params.id)
    if (!appointment) return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 })
    // These are the same appointments exposed to the demo doctor by GET my-doctor.
    if (user.id !== 'user-doctor-1' || !isDemoDoctorAppointment(appointment)) {
      return HttpResponse.json({ message: 'Nu poți modifica programarea altui medic.' }, { status: 403 })
    }
    if (action === 'confirm' || action === 'reject') {
      if (appointment.status !== AppointmentStatus.PENDING) {
        return HttpResponse.json({ message: 'Programarea nu mai este în așteptare.' }, { status: 409 })
      }
    } else if (appointment.status !== AppointmentStatus.CONFIRMED) {
      return HttpResponse.json({ message: 'Programarea nu mai este în așteptare.' }, { status: 409 })
    }
    if (action === 'confirm') appointment.status = AppointmentStatus.CONFIRMED
    if (action === 'reject') {
      appointment.status = AppointmentStatus.REJECTED
      appointment.cancellationReason = (body.reason as string | undefined)?.trim() || 'Refuzat de medic'
    }
    if (action === 'doctor-cancel') {
      appointment.status = AppointmentStatus.CANCELLED
      appointment.cancellationReason = (body.reason as string | undefined)?.trim() || 'Anulată de medic'
    }
    if (action === 'doctor-reschedule') {
      const duration = Date.parse(appointment.endTime) - Date.parse(appointment.startTime)
      appointment.startTime = body.startTime as string
      appointment.endTime = new Date(Date.parse(appointment.startTime) + duration).toISOString()
    }
    return HttpResponse.json(appointment)
  })),

  http.get('/api/specialties', () => HttpResponse.json(getMockSpecialties().sort((a, b) => a.name.localeCompare(b.name, 'ro')))),

  http.post('/api/specialties', async ({ request }) => {
    const denied = adminAccessError(request)
    if (denied) return denied
    const result = createSpecialtySchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    const specialties = getMockSpecialties()
    if (specialties.some(({ name }) => name.toLowerCase() === result.data.name.toLowerCase())) {
      return HttpResponse.json({ message: 'A specialty with this name already exists.' }, { status: 409 })
    }
    const specialty = { ...result.data, id: crypto.randomUUID() }
    localStorage.setItem(SPECIALTIES_STORAGE_KEY, JSON.stringify([...specialties, specialty]))
    return HttpResponse.json(specialty, { status: 201 })
  }),

  http.patch('/api/specialties/:id', async ({ request, params }) => {
    const denied = adminAccessError(request)
    if (denied) return denied
    const result = updateSpecialtySchema.safeParse(await request.json())
    if (!result.success) return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    const specialties = getMockSpecialties()
    const existing = specialties.find(({ id }) => id === params.id)
    if (!existing) return HttpResponse.json({ message: 'Specialty not found.' }, { status: 404 })
    if (result.data.name !== undefined && specialties.some(({ id, name }) => id !== existing.id && name.toLowerCase() === result.data.name?.toLowerCase())) {
      return HttpResponse.json({ message: 'A specialty with this name already exists.' }, { status: 409 })
    }
    const saved = { ...existing, ...result.data }
    localStorage.setItem(SPECIALTIES_STORAGE_KEY, JSON.stringify(specialties.map((item) => item.id === existing.id ? saved : item)))
    return HttpResponse.json(saved)
  }),

  // Mock Doctor Search (Team Matia / Tatar)
  http.get('/api/doctors/search', ({ request }) => {
    const url = new URL(request.url)
    const query = (url.searchParams.get('query') || '').toLowerCase().trim()
    const specialtyId = (url.searchParams.get('specialtyId') || '').trim()
    const city = (url.searchParams.get('city') || '').toLowerCase().trim()

    const consultationType = url.searchParams.get('consultationType')

    let filtered = adminDoctors.filter((doctor) => doctor.approvalStatus === 'APPROVED').map(withCurrentSpecialties)

    if (query) {
      filtered = filtered.filter((doc) => {
        const fullName = `${doc.user.firstName} ${doc.user.lastName}`.toLowerCase()
        const clinic = (doc.clinicName || '').toLowerCase()
        return fullName.includes(query) || clinic.includes(query)
      })
    }

    if (specialtyId) {
      filtered = filtered.filter((doc) =>
        doc.specialties.some(
          (s) => s.specialty.id === specialtyId || s.specialty.name.toLowerCase() === specialtyId.toLowerCase()
        )
      )
    }

    if (city) {
      filtered = filtered.filter((doc) => doc.city.toLowerCase().includes(city))
    }

    if (consultationType === 'ONLINE' || consultationType === 'IN_PERSON') {
      filtered = filtered.filter((doc) => doc.consultationTypes.some((t) => t.type === consultationType))
    }

    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1)
    const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') || '10', 10) || 10))
    const sort = url.searchParams.get('sort') === 'name_desc' ? 'name_desc' : 'name_asc'
    const sorted = sortDoctorsByName(filtered, sort)

    return HttpResponse.json({
      data: sorted.slice((page - 1) * limit, page * limit),
      meta: { total: sorted.length, page, limit, totalPages: Math.ceil(sorted.length / limit) },
    })
  }),

  http.get('/api/doctors/:id', ({ params }) => {
    const found = adminDoctors.find((d) => d.id === params.id)
    if (found) return HttpResponse.json(withCurrentSpecialties(found))
    return HttpResponse.json({ message: 'Profilul medicului nu a fost găsit.' }, { status: 404 })
  }),

  // Patient Appointments API (Sprint 3)
  http.post('/api/appointments', async ({ request }) => {
    const user = getSignedInMockUser(request)
    const body = (await request.json()) as {
      doctorId: string
      specialtyId: string
      type: 'ONLINE' | 'IN_PERSON'
      startTime: string
    }

    const doctor = MOCK_DOCTORS.find((d) => d.id === body.doctorId) || MOCK_DOCTORS[0]
    const specialty =
      doctor.specialties.find((s) => s.specialty.id === body.specialtyId)?.specialty ||
      doctor.specialties[0]?.specialty || { id: body.specialtyId, name: 'Consultație' }
    const consultType = doctor.consultationTypes.find((t) => t.type === body.type)
    const duration = consultType?.durationMinutes || 30
    const price = consultType ? Number(consultType.price) : Number(doctor.consultationFee)
    const start = new Date(body.startTime)
    const end = new Date(start.getTime() + duration * 60 * 1000)

    const newAppointment: MockAppointmentRecord = {
      id: `${doctor.id === 'doc-1' ? 'booked' : 'app'}-${Date.now()}`,
      patientId: user?.id ?? 'user-patient-1',
      doctorId: doctor.id,
      specialtyId: specialty.id,
      type: body.type,
      status: 'PENDING',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      price,
      videoRoomUrl:
        body.type === 'ONLINE' ? `https://medconnect.daily.co/medconnect-${doctor.id}-${Date.now()}` : undefined,
      doctor,
      specialty,
    }

    activeAppointments = [newAppointment, ...activeAppointments]
    return HttpResponse.json(newAppointment, { status: 201 })
  }),

  http.patch('/api/appointments/:id/cancel', async ({ params, request }) => {
    const appointment = activeAppointments.find((a) => a.id === params.id)
    if (!appointment) {
      return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 })
    }

    const body = (await request.json().catch(() => ({}))) as { reason?: string }
    appointment.status = 'CANCELLED'
    if (body.reason) {
      appointment.cancellationReason = body.reason
    }

    return HttpResponse.json(patientAppointment(appointment))
  }),

  http.patch('/api/appointments/:id/reschedule', async ({ params, request }) => {
    const appointment = activeAppointments.find((a) => a.id === params.id)
    if (!appointment) {
      return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 })
    }

    const body = (await request.json()) as { startTime: string }
    const newStart = new Date(body.startTime)
    const durationMs = new Date(appointment.endTime).getTime() - new Date(appointment.startTime).getTime()
    appointment.startTime = newStart.toISOString()
    appointment.endTime = new Date(newStart.getTime() + durationMs).toISOString()
    appointment.status = 'PENDING'

    return HttpResponse.json(patientAppointment(appointment))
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

  // Doctor registration. The account waits for the admin, so the mock does not create a user that can sign in.
  http.post('/api/auth/register/doctor', async ({ request }) => {
    await delay(200)
    const result = registerDoctorSchema.safeParse(await request.json())

    if (!result.success) {
      return HttpResponse.json({ message: result.error.issues[0].message }, { status: 400 })
    }

    const normalizedEmail = result.data.email.trim().toLowerCase()
    const alreadyExists = getMockUsers().some((u) => u.email.toLowerCase() === normalizedEmail)
    if (alreadyExists || normalizedEmail === 'existing@medconnect.org') {
      return HttpResponse.json(
        { message: 'An account with this email address already exists in the system.' },
        { status: 409 }
      )
    }

    return HttpResponse.json(
      { user: { id: `pending-${crypto.randomUUID()}`, email: result.data.email.trim(), role: 'doctor' }, token: 'pending-approval' },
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

  // Admin dashboard stats
  http.get('/api/admin/dashboard/stats', ({ request }) => {
    const denied = adminAccessError(request)
    if (denied) return denied
    return HttpResponse.json({
      totalUsers: 14,
      totalDoctors: adminDoctors.length,
      approvedDoctors: adminDoctors.filter((doctor) => doctor.approvalStatus === 'APPROVED').length,
      pendingDoctors: adminDoctors.filter((doctor) => doctor.approvalStatus === 'PENDING').length,
      appointmentsToday: 2,
    })
  }),

  // Admin pending doctors list
  http.get('/api/admin/pending-doctors', ({ request }) => {
    const denied = adminAccessError(request)
    if (denied) return denied
    return HttpResponse.json(adminDoctors.filter((doctor) => doctor.approvalStatus === 'PENDING').map(withCurrentSpecialties))
  }),

  // Admin update doctor status
  http.patch('/api/admin/doctors/:id/status', async ({ params, request }) => {
    const denied = adminAccessError(request)
    if (denied) return denied
    const body = await request.json() as { status?: unknown }
    if (body.status !== 'APPROVED' && body.status !== 'SUSPENDED') return HttpResponse.json({ message: 'Stare invalidă.' }, { status: 400 })
    const doctor = adminDoctors.find(({ id }) => id === params.id)
    if (!doctor) return HttpResponse.json({ message: 'Medicul nu a fost găsit.' }, { status: 404 })
    doctor.approvalStatus = body.status
    return HttpResponse.json(doctor)
  }),

  // AI Triage (Issue #27, #118, #119, #177)
  http.post('/api/ai/triage', async ({ request }) => {
    await delay(150)
    const user = getMockCookieSessionUser(request)
    if (!user) {
      return HttpResponse.json({ message: 'Autentificarea este necesară.' }, { status: 401 })
    }
    if (user.role !== 'patient') {
      return HttpResponse.json({ message: 'Doar pacienții pot accesa triajul AI.' }, { status: 403 })
    }

    const parsed = aiTriageSchema.safeParse(await request.json())
    if (!parsed.success) {
      return HttpResponse.json(
        { message: parsed.error.issues.map((issue) => issue.message) },
        { status: 400 },
      )
    }

    const normalized = parsed.data.symptomsDescription
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()

    let suggestedSpecialty = { id: 'spec-1', name: 'Cardiologie' }
    if (/(piele|erupt|alunit|mancarim|acnee|eczem)/.test(normalized)) {
      suggestedSpecialty = { id: 'spec-2', name: 'Dermatologie' }
    } else if (/(cap|ametel|migren|amort|vertij)/.test(normalized)) {
      suggestedSpecialty = { id: 'spec-3', name: 'Neurologie' }
    } else if (/(copil|bebelus|pediatr)/.test(normalized) || (parsed.data.patientAge ?? 99) < 18) {
      suggestedSpecialty = { id: 'spec-4', name: 'Pediatrie' }
    } else if (/(inim|palpit|tensiun|piept|cardiac)/.test(normalized)) {
      suggestedSpecialty = { id: 'spec-1', name: 'Cardiologie' }
    }

    return HttpResponse.json(
      {
        suggestedSpecialty,
        reasoning: `Pe baza simptomelor descrise, vă recomandăm o primă evaluare la specialitatea ${suggestedSpecialty.name}. Un medic specialist vă poate oferi o consultație completă și recomandări personalizate.`,
        disclaimer: AI_DISCLAIMER,
      },
      { status: 201 },
    )
  }),
]
