import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { Mail, ArrowLeft } from 'lucide-react'
import { forgotPasswordSchema, type ForgotPasswordFormData } from '../schemas/authSchemas'
import { authApi } from '../api/authApi'
import { AuthCard } from '../../../components/ui/AuthCard'
import { Input } from '../../../components/ui/Input'
import { Label } from '../../../components/ui/Label'
import { Button } from '../../../components/ui/button'
import { Alert } from '../../../components/ui/Alert'

export const ForgotPasswordPage: React.FC = () => {
  const [apiError, setApiError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  })

  const onSubmit = async (data: ForgotPasswordFormData) => {
    try {
      setApiError(null)
      const res = await authApi.forgotPassword(data)
      setSuccessMessage(res.message)
    } catch (err: unknown) {
      if (err instanceof Error) {
        setApiError(err.message)
      } else {
        setApiError('Unable to send request. Please try again.')
      }
    }
  }

  return (
    <AuthCard
      title="Reset password"
      subtitle="Enter the email associated with your account to receive reset instructions"
      footer={
        <Link
          to="/login"
          className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-emerald-600 gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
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
          <Alert variant="success" title="Request sent!">
            {successMessage}
          </Alert>
          <div className="p-3 bg-muted rounded-lg text-xs text-muted-foreground border border-border">
            <strong>Demo / testing note:</strong> To test setting a new password, go directly to:{' '}
            <Link
              to="/reset-password?token=demo-token-123"
              className="text-emerald-600 dark:text-emerald-300 underline font-semibold ml-1"
            >
              Set New Password Screen
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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

          <Button
            type="submit"
            className="w-full mt-2"
            isLoading={isSubmitting}
          >
            {isSubmitting ? 'Sending instructions...' : 'Send reset instructions'}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
