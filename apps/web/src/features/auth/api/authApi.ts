import type {
  LoginFormData,
  RegisterFormData,
  DoctorRegisterFormData,
  ForgotPasswordFormData,
  ResetPasswordFormData,
} from '../schemas/authSchemas'
import type { AuthResponse, ApiMessageResponse, User, UserRole } from '../types/auth'
import { fetchApi } from '@/services/api'
import { UserRole as SharedUserRole } from '@medconnect/shared'
import type { SpecialtyItem } from '../../doctors/doctorProfileApi'

const API_BASE = '/api'

type AuthApiResponse = Omit<AuthResponse, 'user'> & {
  user: Omit<User, 'role'> & { role: UserRole | Uppercase<UserRole>; firstName?: string; lastName?: string }
}

function normalizeSession({ user, token }: AuthApiResponse): AuthResponse {
  const name = user.name || [user.firstName, user.lastName].filter(Boolean).join(' ')
  return { user: { id: user.id, email: user.email, name, role: user.role.toLowerCase() as UserRole }, token }
}

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message || 'An unexpected error occurred.')
  }
  return data as T
}

export const authApi = {
  async login(credentials: LoginFormData): Promise<AuthResponse> {
    const response = await fetchApi<AuthApiResponse>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    return normalizeSession(response)
  },

  async register(data: RegisterFormData): Promise<AuthResponse> {
    const { firstName, lastName, email, password, gdprConsent } = data
    const response = await fetchApi<AuthApiResponse>('/auth/register/patient', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ firstName, lastName, email, password, gdprConsent }),
    })
    return normalizeSession(response)
  },

  async registerDoctor(data: DoctorRegisterFormData): Promise<AuthResponse> {
    const { firstName, lastName, email, password, gdprConsent, clinicName, city, experienceYears, consultationFee, specialtyIds } = data
    const response = await fetchApi<AuthApiResponse>('/auth/register/doctor', {
      method: 'POST',
      body: JSON.stringify({
        firstName, lastName, email, password, gdprConsent, clinicName, city,
        experienceYears, consultationFee, specialtyIds, role: SharedUserRole.DOCTOR,
      }),
    })
    return normalizeSession(response)
  },

  getRegistrationSpecialties(): Promise<SpecialtyItem[]> {
    return fetchApi('/specialties')
  },

  logout(): Promise<ApiMessageResponse> {
    return fetchApi('/auth/logout', { method: 'POST' })
  },

  async forgotPassword(data: ForgotPasswordFormData): Promise<ApiMessageResponse> {
    const res = await fetch(`${API_BASE}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    return handleResponse<ApiMessageResponse>(res)
  },

  async resetPassword(token: string, data: ResetPasswordFormData): Promise<ApiMessageResponse> {
    const res = await fetch(`${API_BASE}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token,
        password: data.password,
      }),
    })
    return handleResponse<ApiMessageResponse>(res)
  },
}
