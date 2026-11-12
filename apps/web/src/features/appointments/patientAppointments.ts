import { AppointmentStatus } from '@medconnect/shared';
import { fetchApi } from '@/services/api';
import type { AppointmentVideoDetails } from './appointmentVideo';

export interface PatientAppointment extends AppointmentVideoDetails {
  doctor: { user: { firstName: string; lastName: string } };
  specialty: { name: string };
  consultationNote: { recommendations: string } | null;
}

export function getPatientAppointments(token: string | null) {
  return fetchApi<PatientAppointment[]>('/appointments/my-patient', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function splitAppointments(appointments: PatientAppointment[], now: number) {
  const upcoming: PatientAppointment[] = [];
  const past: PatientAppointment[] = [];
  for (const appointment of appointments) {
    const active = appointment.status === AppointmentStatus.PENDING || appointment.status === AppointmentStatus.CONFIRMED;
    (active && Date.parse(appointment.endTime) > now ? upcoming : past).push(appointment);
  }
  const byStart = (a: PatientAppointment, b: PatientAppointment) => Date.parse(a.startTime) - Date.parse(b.startTime);
  return { upcoming: upcoming.sort(byStart), past: past.sort((a, b) => byStart(b, a)) };
}
