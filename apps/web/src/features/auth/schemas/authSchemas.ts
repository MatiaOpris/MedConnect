import { z } from 'zod'
import { profileNameSchema } from '@medconnect/shared'

export const loginSchema = z.object({
  email: z
    .string()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address'),
  password: z
    .string()
    .min(1, 'Password is required'),
})

export type LoginFormData = z.infer<typeof loginSchema>

const accountFields = {
  firstName: profileNameSchema,
  lastName: profileNameSchema,
  gdprConsent: z.boolean().refine((accepted) => accepted, 'Select the checkbox to continue.'),
  email: z
    .string()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  confirmPassword: z
    .string()
    .min(1, 'Please confirm your password'),
}

const passwordsMatch = {
  check: (data: { password: string; confirmPassword: string }) => data.password === data.confirmPassword,
  options: { message: 'Passwords do not match', path: ['confirmPassword'] },
}

export const registerSchema = z
  .object(accountFields)
  .refine(passwordsMatch.check, passwordsMatch.options)

export type RegisterFormData = z.infer<typeof registerSchema>

// Doctor registration: the account fields plus the data of the cabinet
export const registerDoctorSchema = z
  .object({
    ...accountFields,
    clinicName: z.string().trim().min(2, 'Enter the name of your clinic or cabinet.').max(120, 'Enter at most 120 characters.'),
    city: z.string().trim().min(2, 'Enter your city.').max(80, 'Enter at most 80 characters.'),
    experienceYears: z.coerce
      .number({ invalid_type_error: 'Enter the years of experience.' })
      .int('Enter a whole number.')
      .min(0, 'Experience cannot be negative.')
      .max(60, 'Enter a value up to 60.'),
    consultationFee: z.coerce
      .number({ invalid_type_error: 'Enter the consultation fee.' })
      .min(0, 'The fee cannot be negative.'),
    specialtyIds: z.array(z.string()).min(1, 'Select at least one specialty.'),
  })
  .refine(passwordsMatch.check, passwordsMatch.options)

export type RegisterDoctorFormData = z.infer<typeof registerDoctorSchema>

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .min(1, 'Email address is required')
    .email('Please enter a valid email address'),
})

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters long')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z
      .string()
      .min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>
