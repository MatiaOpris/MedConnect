import { fetchApi } from '@/services/api';
import { PaymentStatus } from '@medconnect/shared';
import type { PaymentSetupIntentResponse } from '@medconnect/shared';
import type { DoctorProfileDetails } from '../doctors/doctorProfileApi';
import type { AppointmentVideoDetails } from './appointmentVideo';

export type ConsultationType = AppointmentVideoDetails['type'];

export interface AppointmentItem extends AppointmentVideoDetails {
  patientId: string;
  doctorId: string;
  specialtyId: string;
  price: number | string;
  createdAt?: string;
  currency: string;
  paymentStatus: `${PaymentStatus}`;
  stripePaymentIntentId?: string | null;
  paymentCardBrand?: string | null;
  paymentCardLast4?: string | null;
  paymentUpdatedAt?: string | null;
  cancellationReason?: string | null;
  doctor: DoctorProfileDetails;
  specialty: {
    id: string;
    name: string;
    description?: string | null;
  };
  consultationNote?: { recommendations: string; diagnosis?: string; aiSummary?: string | null } | null;
}

export interface CreateAppointmentPayload {
  doctorId: string;
  specialtyId: string;
  type: ConsultationType;
  startTime: string;
  setupIntentId?: string;
}

export function createPaymentSetupIntent() {
  return fetchApi<PaymentSetupIntentResponse>('/payments/setup-intent', { method: 'POST', body: JSON.stringify({}) });
}

export function retryAppointmentPayment(id: string) {
  return fetchApi<AppointmentItem & { clientSecret?: string | null; publishableKey?: string }>(`/appointments/${encodeURIComponent(id)}/payment-retry`, { method: 'POST', body: JSON.stringify({}) });
}

export function replaceAppointmentPaymentMethod(id: string, setupIntentId: string) {
  return fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/payment-method`, { method: 'POST', body: JSON.stringify({ setupIntentId }) });
}

export function cancelDoctorAppointment(id: string, token: string | null) {
  return fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/doctor-cancel`, { method: 'PATCH', headers: token ? { Authorization: `Bearer ${token}` } : undefined, body: JSON.stringify({}) });
}

export function getPatientAppointments(token: string | null) {
  return fetchApi<AppointmentItem[]>('/appointments/my-patient', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function createAppointment(payload: CreateAppointmentPayload) {
  return fetchApi<AppointmentItem>('/appointments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function cancelAppointment(id: string, reason: string, token: string | null) {
  return fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify({ reason }),
  });
}

export function rescheduleAppointment(id: string, startTime: string) {
  return fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/reschedule`, {
    method: 'PATCH',
    body: JSON.stringify({ startTime }),
  });
}

export interface AvailabilitySlot {
  startTime: string;
  endTime: string;
  status: 'FREE' | 'BUSY';
}

export function getDoctorAvailability(doctorId: string, type: ConsultationType, from: string, to: string) {
  const qs = new URLSearchParams({ from, to, type });
  return fetchApi<{ doctorId: string; type: string; durationMinutes: number; slots: AvailabilitySlot[] }>(
    `/doctors/${encodeURIComponent(doctorId)}/availability?${qs.toString()}`,
  );
}
