import { useEffect, useState } from 'react';
import { AppointmentStatus, ConsultationType, PaymentStatus, createVideoTokenResponseSchema, getAppointmentVideoRoomName, VIDEO_EARLY_JOIN_MINUTES } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export interface AppointmentVideoDetails {
  id: string;
  status: `${AppointmentStatus}`;
  paymentStatus?: `${PaymentStatus}`;
  type: `${ConsultationType}`;
  startTime: string;
  endTime: string;
  videoRoomUrl?: string | null;
}

export function videoAvailability(appointment: AppointmentVideoDetails, now: number) {
  if (appointment.type !== ConsultationType.ONLINE) return 'in-person';
  const start = Date.parse(appointment.startTime);
  const end = Date.parse(appointment.endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 'closed';
  if (end <= now) return 'ended';
  if (appointment.status === AppointmentStatus.PENDING) return 'pending';
  if (appointment.status !== AppointmentStatus.CONFIRMED && appointment.status !== AppointmentStatus.COMPLETED) return 'closed';
  if (appointment.paymentStatus !== PaymentStatus.PAID) return 'closed';
  if (now < start - VIDEO_EARLY_JOIN_MINUTES * 60_000) return 'early';
  return getAppointmentVideoRoomName(appointment.videoRoomUrl ?? null) ? 'available' : 'missing-room';
}

export async function getAppointmentVideoToken(id: string, token: string | null) {
  const response = await fetchApi<unknown>(`/appointments/${encodeURIComponent(id)}/video-token`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  return createVideoTokenResponseSchema.parse(response);
}

export function useAppointmentClock(enabled: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return now;
}
