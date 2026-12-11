import React, { createContext, useContext, useState, useEffect } from 'react'
import type { User, UserRole, AuthResponse } from '../types/auth'
import { authApi } from '../api/authApi'

interface AuthContextType {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  isRestoring: boolean
  login: (authData: AuthResponse) => void
  logout: () => void
  setRole: (role: UserRole) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const STORAGE_KEY = 'medconnect_auth'

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(true)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored) as AuthResponse
        setUser(parsed.user)
        setToken(parsed.token ?? null)
      }
    } catch (e) {
      console.error('Failed to restore auth session:', e)
    } finally {
      setIsRestoring(false)
    }
  }, [])

  const login = (authData: AuthResponse) => {
    setUser(authData.user)
    setToken(authData.token ?? null)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(authData))
  }

  const logout = () => {
    void authApi.logout().catch(() => {
      // Clear the local session even when the API cannot be reached.
    })
    setUser(null)
    setToken(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  const setRole = (role: UserRole) => {
    setUser((prev) => {
      if (!prev) return prev
      const updated: User = { ...prev, role }
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        try {
          const parsed = JSON.parse(stored) as AuthResponse
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...parsed, user: updated }))
        } catch {
          // ignore
        }
      }
      return updated
    })
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isRestoring,
        login,
        logout,
        setRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
