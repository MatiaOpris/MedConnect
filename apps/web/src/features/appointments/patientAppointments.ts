import { AppointmentStatus } from '@medconnect/shared';
import type { AppointmentVideoDetails } from './appointmentVideo';

export function splitAppointments<T extends AppointmentVideoDetails>(appointments: T[], now: number) {
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const appointment of appointments) {
    const active = appointment.status === AppointmentStatus.PENDING || appointment.status === AppointmentStatus.CONFIRMED;
    (active && Date.parse(appointment.endTime) > now ? upcoming : past).push(appointment);
  }
  const byStart = (a: T, b: T) => Date.parse(a.startTime) - Date.parse(b.startTime);
  return { upcoming: upcoming.sort(byStart), past: past.sort((a, b) => byStart(b, a)) };
}
