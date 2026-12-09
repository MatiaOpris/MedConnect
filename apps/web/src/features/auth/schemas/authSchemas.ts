import { z } from 'zod'
import { profileNameSchema, registerDoctorSchema } from '@medconnect/shared'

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

export const registerSchema = z
  .object({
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
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type RegisterFormData = z.infer<typeof registerSchema>

const doctorFields = registerDoctorSchema.pick({
  clinicName: true,
  city: true,
  experienceYears: true,
  consultationFee: true,
  specialtyIds: true,
}).extend({
  clinicName: registerDoctorSchema.shape.clinicName.trim().min(2, 'Numele clinicii/cabinetului este obligatoriu'),
  city: registerDoctorSchema.shape.city.trim().min(2, 'Orașul este obligatoriu'),
})

export const doctorRegisterSchema = registerSchema.innerType().extend(doctorFields.shape)
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type DoctorRegisterFormData = z.infer<typeof doctorRegisterSchema>
export type RegistrationFormData = RegisterFormData & Partial<z.infer<typeof doctorFields>>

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
