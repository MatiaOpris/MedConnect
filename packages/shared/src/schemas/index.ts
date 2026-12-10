import { z } from 'zod';
import { UserRole, ConsultationType, DayOfWeek, DoctorApprovalStatus } from '../enums/index';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Adresă de email invalidă');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Parola este obligatorie'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const registerPatientSchema = z.object({
  email: emailSchema,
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

const medicalRecordListSchema = z
  .array(
    z
      .string({ invalid_type_error: 'Elementele listei trebuie să fie text' })
      .trim()
      .min(1, 'Elementele listei nu pot fi goale')
      .max(100, 'Un element poate avea maximum 100 de caractere'),
  )
  .max(30, 'Lista poate avea maximum 30 de elemente')
  .transform((items) => [...new Set(items)]);

export const medicalRecordSchema = z.object({
  allergies: medicalRecordListSchema,
  chronicConditions: medicalRecordListSchema,
  currentMedications: medicalRecordListSchema,
}).strict();

export type MedicalRecordInput = z.infer<typeof medicalRecordSchema>;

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
  setupIntentId: z.string().startsWith('seti_').optional(),
}).strict();

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const paymentMethodUpdateSchema = z.object({ setupIntentId: z.string().startsWith('seti_') }).strict();
export type PaymentMethodUpdateInput = z.infer<typeof paymentMethodUpdateSchema>;

export const consultationNoteSchema = z
  .object({
    diagnosis: z.string().trim().min(2, 'Diagnosticul este obligatoriu').max(500, 'Diagnosticul poate avea cel mult 500 de caractere'),
    clinicalNotes: z.string().trim().max(5000, 'Notițele clinice pot avea cel mult 5000 de caractere').optional().default(''),
    recommendations: z
      .string()
      .trim()
      .min(5, 'Recomandările către pacient sunt obligatorii')
      .max(5000, 'Recomandările pot avea cel mult 5000 de caractere'),
    // Rezumat AI (eventual editat de medic). Lipsă sau null => se salvează null (regula din #30).
    aiSummary: z
      .string()
      .trim()
      .min(1, 'Rezumatul nu poate fi gol')
      .max(2000, 'Rezumatul poate avea cel mult 2000 de caractere')
      .nullable()
      .optional(),
  })
  .strict();

export type ConsultationNoteInput = z.infer<typeof consultationNoteSchema>;

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const timeField = z
  .string()
  .regex(TIME_REGEX, 'Format oră invalid (HH:mm)')
  .refine((t) => !TIME_REGEX.test(t) || Number(t.slice(3)) % 5 === 0, 'Minutele trebuie să fie multiplu de 5');

/** Interval de lucru în ora locală (Europe/Bucharest), `HH:mm`. Pauzele (isBreak) sunt în afara scopului. */
export const weeklyScheduleItemSchema = z.object({
  dayOfWeek: z.nativeEnum(DayOfWeek, { errorMap: () => ({ message: 'Zi a săptămânii invalidă' }) }),
  startTime: timeField,
  endTime: timeField,
  isBreak: z
    .literal(false, { errorMap: () => ({ message: 'Pauzele nu sunt suportate în programul săptămânal' }) })
    .optional(),
});

export const updateWeeklyScheduleSchema = z
  .object({
    slots: z.array(weeklyScheduleItemSchema),
  })
  .superRefine(({ slots }, ctx) => {
    const byDay = new Map<string, Array<{ start: number; end: number; index: number }>>();
    slots.forEach((slot, index) => {
      if (!TIME_REGEX.test(slot.startTime) || !TIME_REGEX.test(slot.endTime)) return;
      const start = toMinutes(slot.startTime);
      const end = toMinutes(slot.endTime);
      if (end <= start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['slots', index, 'endTime'],
          message: 'Ora de final trebuie să fie după ora de început',
        });
        return;
      }
      byDay.set(slot.dayOfWeek, [...(byDay.get(slot.dayOfWeek) ?? []), { start, end, index }]);
    });
    for (const intervals of byDay.values()) {
      const sorted = [...intervals].sort((a, b) => a.start - b.start);
      for (let i = 1; i < sorted.length; i++) {
        // Intervalele adiacente (final == început următor) sunt permise.
        if (sorted[i].start < sorted[i - 1].end) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['slots', sorted[i].index],
            message: 'Intervalele din aceeași zi nu se pot suprapune',
          });
        }
      }
    }
  });

export type UpdateWeeklyScheduleInput = z.infer<typeof updateWeeklyScheduleSchema>;

export const DOCTOR_SEARCH_SORTS = ['name_asc', 'name_desc'] as const;

export type DoctorSearchSort = (typeof DOCTOR_SEARCH_SORTS)[number];

export const doctorSearchSchema = z.object({
  query: z.string().optional(),
  specialtyId: z.string().optional(),
  city: z.string().optional(),
  consultationType: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z
      .nativeEnum(ConsultationType, {
        errorMap: () => ({ message: 'Tipul consultației trebuie să fie IN_PERSON sau ONLINE' }),
      })
      .optional(),
  ),
  page: z.coerce
    .number({ invalid_type_error: 'Pagina trebuie să fie un număr întreg mai mare sau egal cu 1' })
    .int('Pagina trebuie să fie un număr întreg mai mare sau egal cu 1')
    .min(1, 'Pagina trebuie să fie un număr întreg mai mare sau egal cu 1')
    .optional()
    .default(1),
  limit: z.coerce
    .number({ invalid_type_error: 'Dimensiunea paginii trebuie să fie între 1 și 50' })
    .int('Dimensiunea paginii trebuie să fie între 1 și 50')
    .min(1, 'Dimensiunea paginii trebuie să fie între 1 și 50')
    .max(50, 'Dimensiunea paginii trebuie să fie între 1 și 50')
    .optional()
    .default(10),
  sort: z
    .enum(DOCTOR_SEARCH_SORTS, {
      errorMap: () => ({ message: 'Sortarea trebuie să fie name_asc sau name_desc' }),
    })
    .optional()
    .default('name_asc'),
});

export type DoctorSearchInput = z.infer<typeof doctorSearchSchema>;

export const aiTriageSchema = z.object({
  symptomsDescription: z.string().min(10, 'Descrieți simptomele în cel puțin 10 caractere'),
  patientAge: z.number().int().positive().optional(),
  durationDays: z.number().int().positive().optional(),
});

export type AiTriageInput = z.infer<typeof aiTriageSchema>;

/** Fără diagnosis/recommendations: generare din notița salvată. Cu ambele: previzualizare draft (doar medic, fără salvare). */
export const aiSummarizeSchema = z
  .object({
    appointmentId: z.string().uuid('ID programare invalid'),
    diagnosis: z.string().trim().min(2, 'Diagnosticul este obligatoriu').max(500, 'Diagnosticul poate avea cel mult 500 de caractere').optional(),
    recommendations: z
      .string()
      .trim()
      .min(5, 'Recomandările către pacient sunt obligatorii')
      .max(5000, 'Recomandările pot avea cel mult 5000 de caractere')
      .optional(),
  })
  .strict()
  .refine((value) => (value.diagnosis === undefined) === (value.recommendations === undefined), {
    message: 'Trimiteți diagnosticul și recomandările împreună sau niciunul',
  });

export type AiSummarizeInput = z.infer<typeof aiSummarizeSchema>;

const consultationDurationSchema = z
  .number({ invalid_type_error: 'Durata trebuie să fie un număr de minute' })
  .int('Durata trebuie să fie un număr întreg de minute')
  .min(5, 'Durata minimă a unei consultații este 5 minute')
  .max(240, 'Durata maximă a unei consultații este 240 de minute');

const consultationPriceSchema = z
  .number({ invalid_type_error: 'Prețul trebuie să fie un număr' })
  .min(0, 'Prețul nu poate fi negativ')
  .max(100000, 'Prețul este prea mare');

export const consultationTypeInputSchema = z.object({
  type: z.nativeEnum(ConsultationType, {
    errorMap: () => ({ message: 'Tipul consultației trebuie să fie IN_PERSON sau ONLINE' }),
  }),
  durationMinutes: consultationDurationSchema,
  price: consultationPriceSchema,
});

export type ConsultationTypeInput = z.infer<typeof consultationTypeInputSchema>;

export const updateConsultationTypeSchema = z
  .object({
    durationMinutes: consultationDurationSchema,
    price: consultationPriceSchema,
  })
  .partial()
  .refine((value) => value.durationMinutes !== undefined || value.price !== undefined, {
    message: 'Trimiteți cel puțin durata sau prețul',
  });

export type UpdateConsultationTypeInput = z.infer<typeof updateConsultationTypeSchema>;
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

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().max(500, 'The reason can have at most 500 characters').optional(),
});

export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;

export const rescheduleAppointmentSchema = z.object({
  startTime: z.string().datetime('The new start time must be a valid ISO timestamp'),
});

export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must look like YYYY-MM-DD');

export const availabilityQuerySchema = z
  .object({
    from: isoDate,
    to: isoDate,
    type: z.nativeEnum(ConsultationType, {
      errorMap: () => ({ message: 'Type must be IN_PERSON or ONLINE' }),
    }),
  })
  .superRefine((value, ctx) => {
    const from = Date.parse(`${value.from}T00:00:00Z`);
    const to = Date.parse(`${value.to}T00:00:00Z`);
    if (Number.isNaN(from) || Number.isNaN(to)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid date' });
    } else if (to < from) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'The end date cannot be before the start date' });
    } else if ((to - from) / 86400000 > 30) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['to'], message: 'The interval can have at most 31 days' });
    }
  });

export type AvailabilityQueryInput = z.infer<typeof availabilityQuerySchema>;

export const doctorSpecialtyInputSchema = z.object({
  specialtyId: z.string().trim().min(1, 'Specialty id is required'),
});

export type DoctorSpecialtyInput = z.infer<typeof doctorSpecialtyInputSchema>;
export const updateDoctorProfileSchema = z
  .object({
    clinicName: z.string().trim().min(2, 'Clinic name must have at least 2 characters').max(120, 'Clinic name is too long'),
    city: z.string().trim().min(2, 'City must have at least 2 characters').max(80, 'City name is too long'),
    experienceYears: z.number().int('Experience must be a whole number').min(0, 'Experience cannot be negative').max(60, 'Experience is too high'),
    bio: z.string().trim().max(2000, 'Description can have at most 2000 characters').nullable(),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one field to update',
  });

export type UpdateDoctorProfileInput = z.infer<typeof updateDoctorProfileSchema>;

// Breaks and leave (#98). Times are local, same rules as the weekly schedule.
export const breakInputSchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek, { errorMap: () => ({ message: 'Invalid day of the week' }) }),
    startTime: timeField,
    endTime: timeField,
  })
  .strict()
  .refine((b) => !TIME_REGEX.test(b.startTime) || !TIME_REGEX.test(b.endTime) || toMinutes(b.endTime) > toMinutes(b.startTime), {
    path: ['endTime'],
    message: 'The end time must be after the start time',
  });

export type BreakInput = z.infer<typeof breakInputSchema>;

export const updateBreakSchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek, { errorMap: () => ({ message: 'Invalid day of the week' }) }),
    startTime: timeField,
    endTime: timeField,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Send at least one field to update' });

export type UpdateBreakInput = z.infer<typeof updateBreakSchema>;

const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must look like YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), 'Invalid date');

const leaveReason = z.string().trim().max(200, 'The reason can have at most 200 characters').nullable().optional();

export const leaveInputSchema = z
  .object({
    startDate: calendarDate,
    endDate: calendarDate,
    reason: leaveReason,
  })
  .strict()
  .refine((l) => l.endDate >= l.startDate, { path: ['endDate'], message: 'The end date cannot be before the start date' });

export type LeaveInput = z.infer<typeof leaveInputSchema>;

export const updateLeaveSchema = z
  .object({
    startDate: calendarDate,
    endDate: calendarDate,
    reason: leaveReason,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, { message: 'Send at least one field to update' });

export type UpdateLeaveInput = z.infer<typeof updateLeaveSchema>;

// The admin can approve or suspend a doctor, but not send the account back to PENDING
export const updateDoctorStatusSchema = z.object({
  status: z.enum([DoctorApprovalStatus.APPROVED, DoctorApprovalStatus.SUSPENDED], {
    errorMap: () => ({ message: 'Status must be APPROVED or SUSPENDED' }),
  }),
});

export type UpdateDoctorStatusInput = z.infer<typeof updateDoctorStatusSchema>;

const specialtyNameSchema = z
  .string()
  .trim()
  .min(2, 'The name must have at least 2 characters')
  .max(80, 'The name can have at most 80 characters');
const specialtyDescriptionSchema = z
  .string()
  .trim()
  .max(300, 'The description can have at most 300 characters')
  .nullable()
  .optional();

export const createSpecialtySchema = z.object({
  name: specialtyNameSchema,
  description: specialtyDescriptionSchema,
});

export type CreateSpecialtyInput = z.infer<typeof createSpecialtySchema>;

export const updateSpecialtySchema = z
  .object({
    name: specialtyNameSchema,
    description: specialtyDescriptionSchema,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Send at least one field to update',
  });

export type UpdateSpecialtyInput = z.infer<typeof updateSpecialtySchema>;
