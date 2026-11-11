import { z } from 'zod';
import { UserRole, ConsultationType, DayOfWeek } from '../enums/index';

export const loginSchema = z.object({
  email: z.string().email('Adresă de email invalidă'),
  password: z.string().min(8, 'Parola trebuie să aibă minim 8 caractere'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerPatientSchema = z.object({
  email: z.string().email('Adresă de email invalidă'),
  password: z
    .string()
    .min(8, 'Parola trebuie să aibă minim 8 caractere')
    .regex(/[A-Z]/, 'Parola trebuie să conțină cel puțin o majusculă')
    .regex(/[0-9]/, 'Parola trebuie să conțină cel puțin o cifră'),
  firstName: z.string().min(2, 'Prenumele trebuie să aibă minim 2 caractere'),
  lastName: z.string().min(2, 'Numele trebuie să aibă minim 2 caractere'),
  phoneNumber: z.string().optional(),
  gdprConsent: z.boolean().refine((val) => val === true, {
    message: 'Trebuie să acceptați termenii și prelucrarea datelor cu caracter personal conform GDPR',
  }),
});

export type RegisterPatientInput = z.infer<typeof registerPatientSchema>;

export const profileNameSchema = z.string().trim().min(2, 'Enter at least 2 characters.').max(100, 'Enter at most 100 characters.');

export const profilePhoneSchema = z.string().trim().max(30, 'Enter at most 30 characters.').refine((value) => {
  if (!value) return true;
  const digits = value.replace(/\D/g, '').length;
  return /^\+?[0-9 ().-]+$/.test(value) && digits >= 7 && digits <= 15;
}, 'Enter a valid phone number with 7 to 15 digits.');

export const updateProfileSchema = z.object({
  firstName: profileNameSchema.optional(),
  lastName: profileNameSchema.optional(),
  phoneNumber: profilePhoneSchema.nullable().optional().transform((value) => value === '' ? null : value),
}).strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const registerDoctorSchema = registerPatientSchema.extend({
  role: z.literal(UserRole.DOCTOR),
  clinicName: z.string().min(2, 'Numele clinicii/cabinetului este obligatoriu'),
  city: z.string().min(2, 'Orașul este obligatoriu'),
  experienceYears: z.number().int().min(0, 'Experiența nu poate fi negativă'),
  consultationFee: z.number().min(0, 'Tariful nu poate fi negativ'),
  specialtyIds: z.array(z.string()).min(1, 'Selectați cel puțin o specialitate'),
});

export type RegisterDoctorInput = z.infer<typeof registerDoctorSchema>;

export const createAppointmentSchema = z.object({
  doctorId: z.string().uuid('ID medic invalid'),
  specialtyId: z.string().uuid('ID specialitate invalid'),
  type: z.nativeEnum(ConsultationType),
  startTime: z.string().datetime('Data și ora de început trebuie să fie un timestamp ISO valid'),
});

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const consultationNoteSchema = z.object({
  diagnosis: z.string().min(2, 'Diagnosticul este obligatoriu'),
  clinicalNotes: z.string().optional().default(''),
  recommendations: z.string().min(5, 'Recomandările către pacient sunt obligatorii'),
});

export type ConsultationNoteInput = z.infer<typeof consultationNoteSchema>;

export const weeklyScheduleItemSchema = z.object({
  dayOfWeek: z.nativeEnum(DayOfWeek),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format oră invalid (HH:mm)'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Format oră invalid (HH:mm)'),
  isBreak: z.boolean().optional().default(false),
});

export const updateWeeklyScheduleSchema = z.object({
  slots: z.array(weeklyScheduleItemSchema),
});

export type UpdateWeeklyScheduleInput = z.infer<typeof updateWeeklyScheduleSchema>;

export const doctorSearchSchema = z.object({
  query: z.string().optional(),
  specialtyId: z.string().optional(),
  city: z.string().optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export type DoctorSearchInput = z.infer<typeof doctorSearchSchema>;

export const aiTriageSchema = z.object({
  symptomsDescription: z.string().min(10, 'Descrieți simptomele în cel puțin 10 caractere'),
  patientAge: z.number().int().positive().optional(),
  durationDays: z.number().int().positive().optional(),
});

export type AiTriageInput = z.infer<typeof aiTriageSchema>;

export const createVideoRoomResponseSchema = z.object({
  roomName: z.string().min(1),
  roomUrl: z.string().url(),
  expiresAt: z.string().datetime(),
});

export const createVideoTokenRequestSchema = z.object({
  userName: z.string().trim().min(1, 'Numele este obligatoriu').max(50, 'Numele poate avea maximum 50 de caractere'),
});

export const createVideoTokenResponseSchema = z.object({
  roomName: z.string().min(1),
  roomUrl: z.string().url(),
  token: z.string().min(1),
});

export type CreateVideoRoomResponse = z.infer<typeof createVideoRoomResponseSchema>;
export type CreateVideoTokenRequest = z.infer<typeof createVideoTokenRequestSchema>;
export type CreateVideoTokenResponse = z.infer<typeof createVideoTokenResponseSchema>;
