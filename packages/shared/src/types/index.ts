import { UserRole, DoctorApprovalStatus, AppointmentStatus, ConsultationType, DayOfWeek, PaymentStatus } from '../enums/index';
import type { DoctorSearchSort } from '../schemas/index';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  role: UserRole;
  gdprConsent: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Specialty {
  id: string;
  name: string;
  description?: string;
}

export interface ConsultationTypeConfig {
  id: string;
  type: ConsultationType;
  durationMinutes: number;
  price: number;
  currency?: string;
  paymentStatus?: PaymentStatus;
  stripePaymentIntentId?: string | null;
  paymentCardBrand?: string | null;
  paymentCardLast4?: string | null;
  paymentUpdatedAt?: string | null;
  doctorApprovedAt?: string | null;
}

export interface WeeklyScheduleSlot {
  id?: string;
  dayOfWeek: DayOfWeek;
  startTime: string; // "09:00"
  endTime: string;   // "17:00"
  isBreak?: boolean;
}

export interface DoctorProfile {
  id: string;
  userId: string;
  user: User;
  clinicName: string;
  city: string;
  experienceYears: number;
  consultationFee: number;
  approvalStatus: DoctorApprovalStatus;
  specialties: Specialty[];
  consultationTypes: ConsultationTypeConfig[];
  weeklySchedule?: WeeklyScheduleSlot[];
  averageRating?: number;
  totalReviews?: number;
}

export interface DoctorSearchQuery {
  query?: string;
  specialtyId?: string;
  city?: string;
  consultationType?: ConsultationType;
  page?: number;
  limit?: number;
  sort?: DoctorSearchSort;
}

export interface Appointment {
  id: string;
  patientId: string;
  patient?: User;
  doctorId: string;
  doctor?: DoctorProfile;
  specialtyId: string;
  specialty?: Specialty;
  type: ConsultationType;
  status: AppointmentStatus;
  startTime: string; // ISO 8601
  endTime: string;   // ISO 8601
  price: number;
  videoRoomUrl?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
  consultationNote?: ConsultationNote;
}

export interface PaymentSetupIntentResponse {
  setupIntentId: string;
  clientSecret: string;
  publishableKey: string;
}

export interface ConsultationNote {
  id: string;
  appointmentId: string;
  diagnosis: string;
  clinicalNotes: string; // Doctor private/internal notes
  recommendations: string; // Visible to patient
  aiSummary?: string;     // Patient-friendly simplified summary
  createdAt: string;
}

export interface MedicalRecord {
  id: string;
  patientId: string;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  updatedAt: string;
}

/** Dosarul medical servit pacientului (și, prin #183, medicului); updatedAt e null când nu există încă un rând. */
export interface MedicalRecordView {
  patientId: string;
  patient: { firstName: string; lastName: string };
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  updatedAt: string | null;
}

export interface AuthResponse {
  user: User;
  message?: string;
}

export interface VideoRoomCredentials {
  roomName: string;
  roomUrl: string;
  token?: string;
  expiresAt: string;
}
