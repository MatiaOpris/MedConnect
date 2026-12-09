import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, CheckCircle } from 'lucide-react'
import { registerSchema, type RegisterFormData } from '../schemas/authSchemas'
import { authApi } from '../api/authApi'
import { useAuth } from '../context/AuthContext'
import { AuthCard } from '../../../components/ui/AuthCard'
import { Input } from '../../../components/ui/Input'
import { Label } from '../../../components/ui/Label'
import { Button } from '../../../components/ui/button'
import { Alert } from '../../../components/ui/Alert'
import { CheckboxField } from '@/components/ui/checkbox-field'

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      gdprConsent: false,
      email: '',
      password: '',
      confirmPassword: '',
    },
  })

  const passwordValue = watch('password', '')

  const hasMinLength = passwordValue.length >= 8
  const hasUpperCase = /[A-Z]/.test(passwordValue)
  const hasNumber = /[0-9]/.test(passwordValue)

  const onSubmit = async (data: RegisterFormData) => {
    try {
      setApiError(null)
      const res = await authApi.register(data)
      setIsSuccess(true)
      login(res)
      setTimeout(() => {
        navigate('/dashboard')
      }, 1500)
    } catch (err: unknown) {
      if (err instanceof Error) {
        setApiError(err.message)
      } else {
        setApiError('Registration failed. Please try again.')
      }
    }
  }

  return (
    <AuthCard
      title="Create account"
      subtitle="Sign up to access the MedConnect healthcare portal"
      footer={
        <div className="space-y-2">
        <p>
          Are you a doctor?{' '}
          <Link
            to="/register/doctor"
            className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
          >
            Register your cabinet
          </Link>
        </p>
        <p>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-emerald-600 dark:text-emerald-300 hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline"
          >
            Sign in
          </Link>
        </p>
        </div>
      }
    >
      {apiError && (
        <div className="mb-4">
          <Alert variant="error" title="Registration Error">
            {apiError}
          </Alert>
        </div>
      )}

      {isSuccess && (
        <div className="mb-4">
          <Alert variant="success" title="Account created successfully!">
            Your account has been created. Redirecting to your dashboard...
          </Alert>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="firstName" required>First name</Label>
            <Input id="firstName" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
          </div>
          <div>
            <Label htmlFor="lastName" required>Last name</Label>
            <Input id="lastName" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
        </div>
        <div>
          <Label htmlFor="email" required>
            Email address
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="name@example.com"
            autoComplete="email"
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />
        </div>

        <div>
          <Label htmlFor="password" required>
            Password
          </Label>
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="hover:text-foreground focus:outline-none"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            error={errors.password?.message}
            {...register('password')}
          />
          {/* Visual Password requirements check */}
          <div className="mt-2 text-xs space-y-1 text-muted-foreground">
            <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-emerald-600 dark:text-emerald-300 font-medium' : ''}`}>
              <CheckCircle className={`h-3.5 w-3.5 ${hasMinLength ? 'text-emerald-600 dark:text-emerald-300' : 'text-muted-foreground/50'}`} />
              At least 8 characters
            </div>
            <div className={`flex items-center gap-1.5 ${hasUpperCase ? 'text-emerald-600 dark:text-emerald-300 font-medium' : ''}`}>
              <CheckCircle className={`h-3.5 w-3.5 ${hasUpperCase ? 'text-emerald-600 dark:text-emerald-300' : 'text-muted-foreground/50'}`} />
              At least one uppercase letter (A-Z)
            </div>
            <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-emerald-600 dark:text-emerald-300 font-medium' : ''}`}>
              <CheckCircle className={`h-3.5 w-3.5 ${hasNumber ? 'text-emerald-600 dark:text-emerald-300' : 'text-muted-foreground/50'}`} />
              At least one number (0-9)
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="confirmPassword" required>
            Confirm password
          </Label>
          <Input
            id="confirmPassword"
            type={showConfirmPassword ? 'text' : 'password'}
            placeholder="Re-enter your password"
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="hover:text-foreground focus:outline-none"
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
        </div>

        <CheckboxField
          id="gdpr-consent"
          label="I consent to the processing of my personal data for creating and managing my MedConnect account."
          description={<>Read the <Link to="/privacy" target="_blank" rel="noopener" className="font-medium text-primary underline underline-offset-2">privacy notice</Link> before continuing.</>}
          required
          error={errors.gdprConsent?.message}
          {...register('gdprConsent')}
        />

        <Button
          type="submit"
          className="w-full mt-2"
          isLoading={isSubmitting}
          disabled={isSuccess}
        >
          {isSubmitting ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthCard>
  )
}
