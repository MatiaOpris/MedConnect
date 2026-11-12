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

export function openCallWindow(url: string, event: { preventDefault: () => void }) {
  const width = Math.min(1280, window.screen.availWidth || 1280);
  const height = Math.min(720, window.screen.availHeight || 720);
  const left = Math.max(0, ((window.screen.availWidth || 1920) - width) / 2);
  const top = Math.max(0, ((window.screen.availHeight || 1080) - height) / 2);
  const popup = window.open(
    '',
    '_blank',
    `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,resizable=yes`,
  );
  if (popup) {
    event.preventDefault();
    popup.opener = null;
    popup.location.replace(url);
    popup.focus();
  }
}
