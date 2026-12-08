import { fetchApi } from '@/services/api';
import type { AppointmentVideoDetails } from './appointmentVideo';

export interface DoctorAppointment extends AppointmentVideoDetails {
  price: number | string;
  currency: string;
  doctorApprovedAt?: string | null;
  paymentMarkedPaidAt?: string | null;
  patient: { id?: string; firstName: string; lastName: string; email?: string; phoneNumber?: string | null };
  specialty: { name: string };
  cancellationReason?: string | null;
}

export function getDoctorAppointments(token: string | null) {
  return fetchApi<DoctorAppointment[]>('/appointments/my-doctor', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function updateDoctorAppointment(id: string, action: 'confirm' | 'reject', reason: string, token: string | null) {
  // The mutation response omits the patient and specialty relations.
  return fetchApi<AppointmentVideoDetails & { cancellationReason?: string | null }>(`/appointments/${encodeURIComponent(id)}/${action}`, {
    method: 'PATCH',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify(action === 'reject' ? { reason: reason.trim() } : {}),
  });
}

export function markClinicAppointmentPaid(id: string, token: string | null) {
  return fetchApi<DoctorAppointment>(`/appointments/${encodeURIComponent(id)}/clinic-paid`, { method: 'PATCH', headers: token ? { Authorization: `Bearer ${token}` } : undefined, body: JSON.stringify({}) });
}
