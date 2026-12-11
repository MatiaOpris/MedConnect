import { AppointmentStatus, ConsultationType, PaymentStatus } from '@medconnect/shared';
import { expect, it } from 'vitest';
import { videoAvailability, type AppointmentVideoDetails } from './appointmentVideo';

const start = Date.parse('2026-11-18T08:00:00Z');
const minute = 60_000;
const appointment: AppointmentVideoDetails = {
  id: 'a', status: AppointmentStatus.CONFIRMED, type: ConsultationType.ONLINE,
  paymentStatus: PaymentStatus.PAID,
  startTime: new Date(start).toISOString(), endTime: new Date(start + 20 * minute).toISOString(),
  videoRoomUrl: 'https://medconnect.daily.co/medconnect-test',
};

it('opens 10 minutes before the start, not 11', () => {
  expect(videoAvailability(appointment, start - 10 * minute)).toBe('available');
  expect(videoAvailability(appointment, start - 11 * minute)).toBe('early');
});

it('allows a completed appointment inside the window', () => {
  expect(videoAvailability({ ...appointment, status: AppointmentStatus.COMPLETED }, start + minute)).toBe('available');
});

it('ends at the end time', () => {
  expect(videoAvailability(appointment, start + 20 * minute)).toBe('ended');
});

it('keeps unpaid confirmed online appointments closed', () => {
  expect(videoAvailability({ ...appointment, paymentStatus: PaymentStatus.PAYMENT_FAILED }, start)).toBe('closed');
});

it('keeps other statuses closed', () => {
  expect(videoAvailability({ ...appointment, status: AppointmentStatus.PENDING }, start)).toBe('pending');
  expect(videoAvailability({ ...appointment, status: AppointmentStatus.CANCELLED }, start)).toBe('closed');
});
