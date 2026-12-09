import { fetchApi } from '@/services/api';
import type { AppointmentVideoDetails } from './appointmentVideo';

export interface DoctorAppointment extends AppointmentVideoDetails {
  patient: { id?: string; firstName: string; lastName: string; email?: string; phoneNumber?: string | null };
  specialty: { name: string };
  cancellationReason?: string | null;
}

export function getDoctorAppointments(token: string | null) {
  return fetchApi<DoctorAppointment[]>('/appointments/my-doctor', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function updateDoctorAppointment(
  id: string,
  action: 'confirm' | 'reject' | 'doctor-cancel' | 'doctor-reschedule',
  reason: string,
  token: string | null,
  startTime?: string,
) {
  // The mutation response omits the patient and specialty relations.
  return fetchApi<AppointmentVideoDetails & { cancellationReason?: string | null }>(`/appointments/${encodeURIComponent(id)}/${action}`, {
    method: 'PATCH',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify(
      action === 'reject' || action === 'doctor-cancel' ? { reason: reason.trim() }
        : action === 'doctor-reschedule' ? { startTime }
          : {},
    ),
  });
}
