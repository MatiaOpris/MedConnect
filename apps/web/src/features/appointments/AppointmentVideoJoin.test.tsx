import { AppointmentStatus, ConsultationType, PaymentStatus } from '@medconnect/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { AppointmentVideoJoin } from './AppointmentVideoJoin';

vi.mock('@/components/video/VideoCall', () => ({
  VideoCall: ({ roomUrl, token }: { roomUrl: string; token: string }) => (
    <output aria-label="Camera de test">{roomUrl} {token}</output>
  ),
}));

it('requests an appointment token, opens the room, and permits reentry after leaving', async () => {
  const now = Date.now();
  const roomName = 'medconnect-test';
  const roomUrl = `https://medconnect.daily.co/${roomName}`;
  const request = vi.fn();
  server.use(http.post('/api/appointments/test-appointment/video-token', ({ request: incoming }) => {
    request(incoming.headers.get('Authorization'));
    return HttpResponse.json({ roomName, roomUrl, token: 'test-token' });
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AppointmentVideoJoin token="mock-participant" now={now} appointment={{
        id: 'test-appointment', status: AppointmentStatus.CONFIRMED, type: ConsultationType.ONLINE,
        paymentStatus: PaymentStatus.PAID,
        startTime: new Date(now - 60_000).toISOString(), endTime: new Date(now + 60_000).toISOString(), videoRoomUrl: roomUrl,
      }} />
    </QueryClientProvider>,
  );

  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Intră în videoconsultație' }));
  expect(await screen.findByLabelText('Camera de test')).toHaveTextContent(`${roomUrl} test-token`);
  expect(request).toHaveBeenCalledWith('Bearer mock-participant');

  await user.click(screen.getByRole('button', { name: 'Ieși din apel' }));
  expect(screen.queryByLabelText('Camera de test')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Intră în videoconsultație' })).toBeEnabled();
});
