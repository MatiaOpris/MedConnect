import { AppointmentStatus, ConsultationType } from '@medconnect/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { AuthProvider } from '../auth/context/AuthContext';
import { appointmentCallPath, openCallWindow, splitAppointments, type PatientAppointment } from './patientAppointments';
import { PatientAppointmentsPage } from './PatientAppointmentsPage';

function renderPage(role?: 'patient' | 'doctor') {
  if (role) {
    const id = `user-${role}-1`;
    localStorage.setItem('medconnect_auth', JSON.stringify({
      user: { id, email: `${role}@medconnect.org`, role }, token: `mock-jwt-token-${id}-1`,
    }));
  }
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider><MemoryRouter><PatientAppointmentsPage /></MemoryRouter></AuthProvider>
    </QueryClientProvider>,
  );
}

const appointment: PatientAppointment = {
  id: 'a1', status: AppointmentStatus.CONFIRMED, type: ConsultationType.ONLINE,
  startTime: '2026-11-18T08:00:00Z', endTime: '2026-11-18T08:20:00Z',
  videoRoomUrl: 'https://medconnect.daily.co/room-1',
  doctor: { user: { firstName: 'Mara', lastName: 'Ionescu' } },
  specialty: { name: 'Dermatologie' }, consultationNote: null,
};

describe('Patient appointments', () => {
  it('shows upcoming statuses and a link for the active online visit, then recommendations in history', async () => {
    renderPage('patient');
    const upcoming = await screen.findByRole('region', { name: 'Programări viitoare' });
    expect(within(upcoming).getByText('În așteptare')).toBeInTheDocument();
    expect(within(upcoming).getByText('Confirmată')).toBeInTheDocument();
    const callLink = within(upcoming).getByRole('link', { name: 'Intră în videoconsultație' });
    expect(callLink).toHaveAttribute('href', '/call/demo-consultatie');
    expect(callLink).toHaveAttribute('target', '_blank');
    expect(callLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByText('Recomandările medicului')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Trecute' }));
    const history = screen.getByRole('region', { name: 'Programări trecute' });
    expect(within(history).getByText('Finalizată')).toBeInTheDocument();
    expect(within(history).getByText('Revino la control la data stabilită împreună cu medicul.')).toBeInTheDocument();
    expect(within(history).queryByRole('link', { name: 'Intră în videoconsultație' })).not.toBeInTheDocument();
  });

  it('retries a failed request and displays both empty states', async () => {
    server.use(
      http.get('/api/appointments/my-patient', () => HttpResponse.json({}, { status: 500 }), { once: true }),
      http.get('/api/appointments/my-patient', () => HttpResponse.json([])),
    );
    renderPage('patient');
    expect(await screen.findByRole('alert')).toHaveTextContent('Programările nu au putut fi încărcate.');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));
    expect(await screen.findByText('Nu ai programări viitoare.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trecute' }));
    expect(screen.getByText('Nu ai programări în istoric.')).toBeInTheDocument();
  });

  it('does not request patient records for a doctor account', () => {
    const request = vi.fn();
    server.use(http.get('/api/appointments/my-patient', () => {
      request();
      return HttpResponse.json([]);
    }));
    renderPage('doctor');
    expect(screen.getByText('Această pagină este disponibilă pentru conturile de pacient.')).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it('shows recommendations for an elapsed confirmed visit with a note', async () => {
    const past = {
      ...appointment,
      startTime: new Date(Date.now() - 3_600_000).toISOString(),
      endTime: new Date(Date.now() - 2_400_000).toISOString(),
      consultationNote: { recommendations: 'Revenire la control.' },
    };
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([past])));
    renderPage('patient');
    await screen.findByText('Nu ai programări viitoare.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Trecute' }));
    expect(screen.getByText('Revenire la control.')).toBeInTheDocument();
  });

  it('puts terminal statuses and elapsed appointments in history, with nearest visits first in upcoming', () => {
    const now = Date.parse('2026-11-17T08:00:00Z');
    const cancelled = { ...appointment, id: 'cancelled', status: AppointmentStatus.CANCELLED };
    const rejected = { ...appointment, id: 'rejected', status: AppointmentStatus.REJECTED };
    const elapsed = { ...appointment, id: 'elapsed', startTime: '2026-11-16T08:00:00Z', endTime: '2026-11-16T08:20:00Z' };
    const later = { ...appointment, id: 'later', startTime: '2026-11-19T08:00:00Z', endTime: '2026-11-19T08:20:00Z' };
    const result = splitAppointments([later, cancelled, rejected, appointment, elapsed], now);
    expect(result.upcoming.map(({ id }) => id)).toEqual(['a1', 'later']);
    expect(result.past.map(({ id }) => id)).toEqual(['cancelled', 'rejected', 'elapsed']);
  });

  it('only routes confirmed online appointments with a Daily room during their scheduled window', () => {
    const active = Date.parse(appointment.startTime);
    expect(appointmentCallPath(appointment, active)).toBe('/call/room-1');
    expect(appointmentCallPath(appointment, active - 1)).toBeNull();
    expect(appointmentCallPath(appointment, Date.parse(appointment.endTime))).toBeNull();
    expect(appointmentCallPath({ ...appointment, status: AppointmentStatus.PENDING }, active)).toBeNull();
    expect(appointmentCallPath({ ...appointment, type: ConsultationType.IN_PERSON }, active)).toBeNull();
    expect(appointmentCallPath({ ...appointment, videoRoomUrl: 'https://daily.co.example.org/room-1' }, active)).toBeNull();
  });

  it('openCallWindow opens a new window with custom dimensions and focuses it', () => {
    const focus = vi.fn();
    const preventDefault = vi.fn();
    const open = vi.spyOn(window, 'open').mockReturnValue({ focus } as unknown as Window);

    openCallWindow('/call/demo-room', { preventDefault });

    expect(open).toHaveBeenCalledWith(
      '/call/demo-room',
      '_blank',
      expect.stringContaining('width=1280,height=720'),
    );
    expect(preventDefault).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
    open.mockRestore();
  });
});
