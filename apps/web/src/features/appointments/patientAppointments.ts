import { AppointmentStatus, ConsultationType } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export { openCallWindow } from '@/services/video';

export interface PatientAppointment {
  id: string;
  status: AppointmentStatus;
  type: ConsultationType;
  startTime: string;
  endTime: string;
  videoRoomUrl: string | null;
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

export function appointmentCallPath(appointment: PatientAppointment, now: number): string | null {
  if (appointment.type !== ConsultationType.ONLINE || appointment.status !== AppointmentStatus.CONFIRMED ||
      !(Date.parse(appointment.startTime) <= now && now < Date.parse(appointment.endTime)) || !appointment.videoRoomUrl) {
    return null;
  }

  try {
    const url = new URL(appointment.videoRoomUrl);
    const room = url.pathname.match(/^\/([A-Za-z0-9_-]+)\/?$/)?.[1];
    if (url.protocol === 'https:' && url.hostname.endsWith('.daily.co') && room) return `/call/${room}`;
  } catch {
    // A missing or invalid room should not prevent displaying the appointment.
  }
  return null;
}
