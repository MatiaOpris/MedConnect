import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Lock, Eye, EyeOff, CheckCircle } from 'lucide-react'
import { resetPasswordSchema, type ResetPasswordFormData } from '../schemas/authSchemas'
import { authApi } from '../api/authApi'
import { AuthCard } from '../../../components/ui/AuthCard'
import { Input } from '../../../components/ui/Input'
import { Label } from '../../../components/ui/Label'
import { Button } from '../../../components/ui/button'
import { Alert } from '../../../components/ui/Alert'

export const ResetPasswordPage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || 'demo-token'

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  const passwordValue = watch('password', '')
  const hasMinLength = passwordValue.length >= 8
  const hasUpperCase = /[A-Z]/.test(passwordValue)
  const hasNumber = /[0-9]/.test(passwordValue)

  const onSubmit = async (data: ResetPasswordFormData) => {
    try {
      setApiError(null)
      const res = await authApi.resetPassword(token, data)
      setSuccessMessage(res.message)
      setTimeout(() => {
        navigate('/login')
      }, 2000)
    } catch (err: unknown) {
      if (err instanceof Error) {
        setApiError(err.message)
      } else {
        setApiError('Unable to update password. Please try again.')
      }
    }
  }

  return (
    <AuthCard
      title="Set new password"
      subtitle="Enter a new password for your account"
      footer={
        <p>
          Remember your password?{' '}
          <Link
            to="/login"
            className="font-semibold text-emerald-600 dark:text-emerald-300 hover:text-emerald-700 dark:hover:text-emerald-300 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      {apiError && (
        <div className="mb-4">
          <Alert variant="error" title="Error">
            {apiError}
          </Alert>
        </div>
      )}

      {successMessage ? (
        <div className="space-y-4">
          <Alert variant="success" title="Password changed!">
            {successMessage} Redirecting to sign in...
          </Alert>
          <div className="pt-2">
            <Button
              type="button"
              className="w-full"
              onClick={() => navigate('/login')}
            >
              Go to Sign In
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="password" required>
              New password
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
              Confirm new password
            </Label>
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              placeholder="Re-enter your new password"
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

          <Button
            type="submit"
            className="w-full mt-2"
            isLoading={isSubmitting}
          >
            {isSubmitting ? 'Saving new password...' : 'Save new password'}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
