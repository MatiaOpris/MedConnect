import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, CheckCircle } from 'lucide-react'
import { registerSchema, registerDoctorSchema, type RegisterFormData, type RegisterDoctorFormData } from '../schemas/authSchemas'
import { authApi } from '../api/authApi'
import { useAuth } from '../context/AuthContext'
import { AuthCard } from '../../../components/ui/AuthCard'
import { Input } from '../../../components/ui/Input'
import { Label } from '../../../components/ui/Label'
import { Button } from '../../../components/ui/button'
import { Alert } from '../../../components/ui/Alert'
import { CheckboxField } from '@/components/ui/checkbox-field'
import { ErrorMessage } from '@/components/ui/error-message'
import { fetchApi } from '@/services/api'
import type { SpecialtyItem } from '../../doctors/doctorProfileApi'

type RegistrationFormData = RegisterFormData & Partial<RegisterDoctorFormData>

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { login } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [isSuccess, setIsSuccess] = useState(false)
  const doctor = pathname === '/register/doctor'
  const specialties = useQuery({
    queryKey: ['registration-specialties'],
    queryFn: () => fetchApi<SpecialtyItem[]>('/specialties'),
    enabled: doctor,
    retry: false,
  })

  useEffect(() => {
    if (!isSuccess || doctor) return
    const timer = window.setTimeout(() => navigate('/dashboard'), 1500)
    return () => window.clearTimeout(timer)
  }, [isSuccess, doctor, navigate])

  const {
    register,
    handleSubmit,
    watch,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationFormData>({
    resolver: zodResolver(doctor ? registerDoctorSchema : registerSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      gdprConsent: false,
      email: '',
      password: '',
      confirmPassword: '',
      clinicName: '',
      city: '',
      specialtyIds: [],
    },
  })

  const passwordValue = watch('password', '')

  const hasMinLength = passwordValue.length >= 8
  const hasUpperCase = /[A-Z]/.test(passwordValue)
  const hasNumber = /[0-9]/.test(passwordValue)

  const onSubmit = async (data: RegistrationFormData) => {
    try {
      setApiError(null)
      if (doctor) {
        await authApi.registerDoctor(registerDoctorSchema.parse(data))
      } else {
        const session = await authApi.register(data)
        login(session)
      }
      setIsSuccess(true)
    } catch (err: unknown) {
      if (err instanceof Error) {
        setApiError(err.message)
      } else {
        setApiError('Registration failed. Please try again.')
      }
    }
  }

  if (isSuccess) {
    return (
      <AuthCard title={doctor ? 'Cerere de înregistrare trimisă' : 'Account created successfully!'}>
        <p role="status" className="text-sm text-muted-foreground">
          {doctor
            ? 'Contul tău de medic a fost creat și este în așteptarea aprobării administratorului.'
            : 'Your account has been created. Redirecting to your dashboard...'}
        </p>
        {doctor && (
          <Link to="/login" className="mt-4 inline-block font-semibold text-primary underline underline-offset-2 hover:text-primary/80">
            Autentificare
          </Link>
        )}
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Create account"
      subtitle="Sign up to access the MedConnect healthcare portal"
      footer={
        <p>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-primary hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <div role="group" aria-label="Tipul contului" className="mb-4 grid grid-cols-2 gap-2">
        <Button type="button" variant={doctor ? 'outline' : 'default'} aria-pressed={!doctor}
          disabled={isSubmitting}
          onClick={() => { navigate('/register'); clearErrors(); setApiError(null) }}>Pacient</Button>
        <Button type="button" variant={doctor ? 'default' : 'outline'} aria-pressed={doctor}
          disabled={isSubmitting}
          onClick={() => { navigate('/register/doctor'); clearErrors(); setApiError(null) }}>Medic</Button>
      </div>
      {doctor && (
        <p className="mb-4 rounded-lg bg-secondary p-3 text-sm text-secondary-foreground">
          Contul de medic necesită aprobarea administratorului. Profilul tău va fi disponibil pacienților după aprobare.
        </p>
      )}
      {apiError && (
        <div className="mb-4">
          <Alert variant="error" title="Registration Error">
            {apiError}
          </Alert>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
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

        {doctor && (
          <fieldset className="min-w-0 space-y-4">
            <legend className="mb-3 font-semibold">Date profesionale</legend>
            <fieldset aria-describedby="specialties-error" className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Specialități *</legend>
              {specialties.isPending ? <p role="status" className="text-sm">Se încarcă specialitățile…</p>
                : specialties.isError ? (
                  <div className="space-y-2">
                    <ErrorMessage>Specialitățile nu au putut fi încărcate.</ErrorMessage>
                    <Button type="button" variant="outline" onClick={() => void specialties.refetch()} disabled={specialties.isFetching}>Reîncearcă</Button>
                  </div>
                ) : specialties.data.length === 0 ? <p className="text-sm">Nu există specialități disponibile momentan.</p>
                  : specialties.data.map((specialty) => (
                    <CheckboxField key={specialty.id} id={`specialty-${specialty.id}`} label={specialty.name}
                      value={specialty.id} {...register('specialtyIds')} />
                  ))}
              <ErrorMessage id="specialties-error">{errors.specialtyIds?.message}</ErrorMessage>
            </fieldset>
            <div>
              <Label htmlFor="clinicName" required>Clinică / cabinet</Label>
              <Input id="clinicName" autoComplete="organization" error={errors.clinicName?.message} {...register('clinicName')} />
            </div>
            <div>
              <Label htmlFor="city" required>Oraș</Label>
              <Input id="city" autoComplete="address-level2" error={errors.city?.message} {...register('city')} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="experienceYears" required>Ani de experiență</Label>
                <Input id="experienceYears" type="number" min="0" step="1" error={errors.experienceYears?.message}
                  {...register('experienceYears', { valueAsNumber: true })} />
              </div>
              <div>
                <Label htmlFor="consultationFee" required>Tarif consultație (lei)</Label>
                <Input id="consultationFee" type="number" min="0" step="0.01" error={errors.consultationFee?.message}
                  {...register('consultationFee', { valueAsNumber: true })} />
              </div>
            </div>
          </fieldset>
        )}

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
          disabled={doctor && (specialties.isPending || specialties.isError || !specialties.data?.length)}
        >
          {isSubmitting ? 'Creating account...' : doctor ? 'Înregistrează-te ca medic' : 'Create account'}
        </Button>
        </fieldset>
      </form>
    </AuthCard>
  )
}
