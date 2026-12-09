import React, { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff } from 'lucide-react'
import { registerDoctorSchema, type RegisterDoctorFormData } from '../schemas/authSchemas'
import { authApi } from '../api/authApi'
import { getSpecialties, type SpecialtyItem } from '../../doctors/doctorProfileApi'
import { AuthCard } from '../../../components/ui/AuthCard'
import { Input } from '../../../components/ui/Input'
import { Label } from '../../../components/ui/Label'
import { Button } from '../../../components/ui/button'
import { Alert } from '../../../components/ui/Alert'
import { CheckboxField } from '@/components/ui/checkbox-field'

// Doctor sign up. The account stays PENDING until an admin approves it,
// so after the request we only show a message, we do not sign the doctor in.
export const RegisterDoctorPage: React.FC = () => {
  const [showPassword, setShowPassword] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [specialties, setSpecialties] = useState<SpecialtyItem[]>([])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterDoctorFormData>({
    resolver: zodResolver(registerDoctorSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
      clinicName: '',
      city: '',
      specialtyIds: [],
      gdprConsent: false,
    },
  })

  useEffect(() => {
    getSpecialties().then(setSpecialties)
  }, [])

  const onSubmit = async (data: RegisterDoctorFormData) => {
    try {
      setApiError(null)
      await authApi.registerDoctor(data)
      setIsSubmitted(true)
    } catch (err: unknown) {
      setApiError(err instanceof Error ? err.message : 'Registration failed. Please try again.')
    }
  }

  if (isSubmitted) {
    return (
      <AuthCard
        title="Request sent"
        subtitle="Your doctor account is waiting for approval"
        footer={
          <p>
            <Link to="/login" className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline">
              Go to sign in
            </Link>
          </p>
        }
      >
        <Alert variant="success" title="Account created">
          An admin will check your data. Until then patients cannot find you in the search and you cannot receive appointments.
        </Alert>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Register as a doctor"
      subtitle="Create your account. An admin has to approve it before patients can book you."
      footer={
        <p>
          Not a doctor?{' '}
          <Link to="/register" className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline">
            Create a patient account
          </Link>
        </p>
      }
    >
      {apiError && (
        <div className="mb-4">
          <Alert variant="error" title="Registration Error">
            {apiError}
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
          <Label htmlFor="email" required>Email address</Label>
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
          <Label htmlFor="password" required>Password</Label>
          <Input
            id="password"
            type={showPassword ? 'text' : 'password'}
            placeholder="At least 8 characters, one uppercase letter and one number"
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="hover:text-slate-600 focus:outline-none"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            error={errors.password?.message}
            {...register('password')}
          />
        </div>

        <div>
          <Label htmlFor="confirmPassword" required>Confirm password</Label>
          <Input
            id="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            leftIcon={<Lock className="h-4 w-4" />}
            error={errors.confirmPassword?.message}
            {...register('confirmPassword')}
          />
        </div>

        <div>
          <Label htmlFor="clinicName" required>Clinic or cabinet name</Label>
          <Input id="clinicName" error={errors.clinicName?.message} {...register('clinicName')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="city" required>City</Label>
            <Input id="city" error={errors.city?.message} {...register('city')} />
          </div>
          <div>
            <Label htmlFor="experienceYears" required>Years of experience</Label>
            <Input id="experienceYears" type="number" min={0} error={errors.experienceYears?.message} {...register('experienceYears')} />
          </div>
        </div>

        <div>
          <Label htmlFor="consultationFee" required>Consultation fee (RON)</Label>
          <Input id="consultationFee" type="number" min={0} error={errors.consultationFee?.message} {...register('consultationFee')} />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Specialties *</legend>
          {specialties.map((specialty) => (
            <CheckboxField
              key={specialty.id}
              id={`specialty-${specialty.id}`}
              label={specialty.name}
              value={specialty.id}
              {...register('specialtyIds')}
            />
          ))}
          {errors.specialtyIds?.message && (
            <p role="alert" className="text-sm text-red-600">{errors.specialtyIds.message}</p>
          )}
        </fieldset>

        <CheckboxField
          id="gdpr-consent"
          label="I consent to the processing of my personal data for creating and managing my MedConnect account."
          description={<>Read the <Link to="/privacy" target="_blank" rel="noopener" className="font-medium text-primary underline underline-offset-2">privacy notice</Link> before continuing.</>}
          required
          error={errors.gdprConsent?.message}
          {...register('gdprConsent')}
        />

        <Button type="submit" className="w-full mt-2" isLoading={isSubmitting}>
          {isSubmitting ? 'Sending request...' : 'Send registration request'}
        </Button>
      </form>
    </AuthCard>
  )
}
