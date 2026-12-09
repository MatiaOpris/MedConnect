import { z } from 'zod';
import { loginSchema, registerPatientSchema } from '@medconnect/shared';

/** Emailul se normalizează (trim + lowercase) exact ca la login. */
export const forgotPasswordSchema = z.object({
  email: loginSchema.shape.email,
});

export type ForgotPasswordBody = z.output<typeof forgotPasswordSchema>;

/** Parola nouă respectă aceeași regulă ca la înregistrare. */
export const resetPasswordSchema = z.object({
  token: z
    .string({ required_error: 'Link-ul de resetare lipsește.' })
    .trim()
    .min(1, 'Link-ul de resetare lipsește.')
    .max(256, 'Link-ul de resetare este invalid sau a expirat.'),
  password: registerPatientSchema.shape.password,
});

export type ResetPasswordBody = z.output<typeof resetPasswordSchema>;
