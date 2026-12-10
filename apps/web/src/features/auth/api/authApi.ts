import type {
  LoginFormData,
  RegisterFormData,
  RegisterDoctorFormData,
  ForgotPasswordFormData,
  ResetPasswordFormData,
} from '../schemas/authSchemas'
import type { AuthResponse, ApiMessageResponse, User, UserRole } from '../types/auth'
import { fetchApi } from '@/services/api'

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

  // The account is created with the status PENDING, an admin has to approve it.
  // That is why the page does not sign the doctor in after this call.
  async registerDoctor(data: RegisterDoctorFormData): Promise<void> {
    const { confirmPassword: _confirmPassword, ...fields } = data
    await fetchApi('/auth/register/doctor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, role: 'DOCTOR' }),
    })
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
