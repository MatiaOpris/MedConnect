import type {
  LoginFormData,
  RegisterFormData,
  ForgotPasswordFormData,
  ResetPasswordFormData,
} from '../schemas/authSchemas'
import type { AuthResponse, ApiMessageResponse } from '../types/auth'

const API_BASE = '/api'

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.message || 'An unexpected error occurred.')
  }
  return data as T
}

export const authApi = {
  async login(credentials: LoginFormData): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    })
    return handleResponse<AuthResponse>(res)
  },

  async register(data: RegisterFormData): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: data.email,
        password: data.password,
      }),
    })
    return handleResponse<AuthResponse>(res)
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
