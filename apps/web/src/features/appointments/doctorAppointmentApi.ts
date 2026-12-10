import { fetchApi } from '@/services/api';
import type { AppointmentVideoDetails } from './appointmentVideo';
import type { ConsultationNote, ConsultationNoteInput } from '@medconnect/shared';

export interface DoctorAppointment extends AppointmentVideoDetails {
  patient: { id?: string; firstName: string; lastName: string; email?: string; phoneNumber?: string | null };
  specialty: { name: string };
  cancellationReason?: string | null;
  consultationNote?: ConsultationNote | null;
}

export function getConsultationNote(id: string, token: string | null) {
  return fetchApi<ConsultationNote>(`/appointments/${encodeURIComponent(id)}/notes`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function saveConsultationNote(id: string, data: ConsultationNoteInput, token: string | null) {
  return fetchApi<ConsultationNote>(`/appointments/${encodeURIComponent(id)}/notes`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify(data),
  });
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
