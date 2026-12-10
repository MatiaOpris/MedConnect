import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { server } from '@/mocks/server';
import { resetMockAppointments } from '@/mocks/handlers';
import { AuthProvider } from '../auth/context/AuthContext';
import { AppointmentsPage } from './AppointmentsPage';
import { videoAvailability } from './appointmentVideo';
import { getPatientAppointments, type AppointmentItem } from './appointmentApi';

vi.mock('@/components/video/VideoCall', () => ({ VideoCall: () => null }));

function renderPage(role = 'patient') {
  const id = `user-${role}-1`;
  localStorage.setItem('medconnect_auth', JSON.stringify({
    user: { id, email: `${role}@medconnect.org`, role },
    token: `mock-jwt-token-${id}-1`,
  }));
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return { ...render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/appointments']}>
        <AuthProvider><AppointmentsPage /></AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  ), queryClient };
}

async function historyAppointment(overrides: Partial<AppointmentItem> = {}): Promise<AppointmentItem> {
  const [base] = await getPatientAppointments('mock-jwt-token-user-patient-1-1');
  return { ...base, id: 'history-1', status: 'COMPLETED', startTime: '2020-01-02T08:00:00Z', endTime: '2020-01-02T08:30:00Z', ...overrides };
}

describe('AppointmentsPage', () => {
  beforeEach(() => {
    resetMockAppointments();
  });
  it('shows multiline recommendations in the right history card without rendering private notes or HTML', async () => {
    const recommendations = 'Revino la control.\n\nPăstrează documentele consultației.\n<script>privat()</script>';
    const first = await historyAppointment({ consultationNote: {
      diagnosis: 'Control cardiologic', recommendations,
      ...{ clinicalNotes: 'Notițe private ale medicului' },
    } });
    const second = await historyAppointment({ id: 'history-2', consultationNote: { recommendations: 'Recomandări pentru a doua consultație.' } });
    const future = await historyAppointment({ id: 'future', status: 'CONFIRMED', startTime: '2099-01-01T10:00:00Z', endTime: '2099-01-01T10:30:00Z', consultationNote: { recommendations: 'Recomandări din afara istoricului.' } });
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([first, second, future])));
    const user = userEvent.setup();
    const { container } = renderPage();
    await screen.findByText('Dr. Andrei Popescu');
    expect(screen.queryByRole('region', { name: 'Recomandări medicale' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /istoric & anulate/i }));
    const reports = screen.getAllByRole('region', { name: 'Recomandări medicale' });
    expect(reports).toHaveLength(2);
    const firstReport = reports.find((report) => report.textContent?.includes('Control cardiologic'))!;
    expect(within(firstReport).getByText(/Revino la control/).textContent).toBe(recommendations);
    expect(firstReport.closest('article, [role="article"]')).not.toHaveTextContent('Recomandări pentru a doua consultație.');
    expect(screen.queryByText('Recomandări din afara istoricului.')).not.toBeInTheDocument();
    expect(screen.queryByText('Notițe private ale medicului')).not.toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
  });

  it.each([null, { recommendations: '  \n  ' }])('explains missing recommendations on completed consultations: %s', async (consultationNote) => {
    const completed = await historyAppointment({ consultationNote });
    const cancelled = await historyAppointment({ id: 'cancelled', status: 'CANCELLED', consultationNote: null });
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([completed, cancelled])));
    renderPage();
    await screen.findByText('Nu ai nicio programare viitoare');
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(screen.getAllByRole('region', { name: 'Recomandări medicale' })).toHaveLength(1);
    expect(screen.getByText('Medicul nu a adăugat încă recomandări pentru această consultație.')).toBeInTheDocument();
    expect(screen.queryByText('Diagnostic')).not.toBeInTheDocument();
  });

  it('fetches newly saved recommendations when entering history', async () => {
    let completed = await historyAppointment({ consultationNote: null });
    const get = vi.fn(() => HttpResponse.json([completed]));
    server.use(http.get('/api/appointments/my-patient', get));
    renderPage();
    await screen.findByText('Nu ai nicio programare viitoare');
    completed = { ...completed, consultationNote: { recommendations: 'Recomandări salvate după încărcarea listei.' } };
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(await screen.findByText('Recomandări salvate după încărcarea listei.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /istoric & anulate/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates recommendations while history remains open', async () => {
    let completed = await historyAppointment({ consultationNote: { recommendations: 'Recomandarea inițială.' } });
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([completed])));
    const { queryClient } = renderPage();
    await screen.findByText('Nu ai nicio programare viitoare');
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    await screen.findByText('Recomandarea inițială.');
    completed = { ...completed, consultationNote: { recommendations: 'Recomandarea actualizată.' } };
    await act(async () => { await queryClient.invalidateQueries({ queryKey: ['patient-appointments'] }); });
    expect(await screen.findByText('Recomandarea actualizată.')).toBeInTheDocument();
    expect(screen.queryByText('Recomandarea inițială.')).not.toBeInTheDocument();
  });

  it('keeps already-loaded recommendations readable if refreshing history fails', async () => {
    const completed = await historyAppointment({ consultationNote: { recommendations: 'Recomandări deja încărcate.' } });
    let calls = 0;
    server.use(http.get('/api/appointments/my-patient', () => ++calls === 1
      ? HttpResponse.json([completed]) : HttpResponse.json({}, { status: 503 })));
    renderPage();
    await screen.findByText('Nu ai nicio programare viitoare');
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    await screen.findByRole('alert');
    expect(screen.getByText('Recomandări deja încărcate.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reîncearcă' })).toBeEnabled();
  });
  it('renders patient appointments list with tabs and appointment cards', async () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: /programările mele/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /programări viitoare/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /istoric & anulate/i })).toBeInTheDocument();

    // Verify appointments loaded from mock
    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();
    expect(screen.getByText('Cardiologie')).toBeInTheDocument();
    const join = screen.getAllByRole('button', { name: 'Intră în videoconsultație' });
    expect(join[0]).toBeEnabled();
    expect(join.slice(1).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.queryByText('Revino la control la data stabilită împreună cu medicul.')).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(screen.getByText('Revino la control la data stabilită împreună cu medicul.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Intră în videoconsultație' })).not.toBeInTheDocument();
  });

  it('allows canceling an appointment with confirmation modal and reason', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const cancelButton = screen.getAllByRole('button', { name: /anulează/i })[0];
    await user.click(cancelButton);

    // Modal appears
    expect(screen.getByRole('heading', { level: 3, name: /anulare programare/i })).toBeInTheDocument();

    const reasonInput = screen.getByLabelText(/motivul anulării/i);
    await user.type(reasonInput, 'Nu mai pot ajunge');

    const confirmCancelButton = screen.getByRole('button', { name: /confirmă anularea/i });
    await user.click(confirmCancelButton);

    // Modal closes and status changes or tab updates
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 3, name: /anulare programare/i })).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(await screen.findByText('Nu mai pot ajunge')).toBeInTheDocument();
  });

  it('allows opening the reschedule modal', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const rescheduleButton = screen.getAllByRole('button', { name: /reprogramează/i })[0];
    await user.click(rescheduleButton);

    expect(screen.getByRole('heading', { level: 3, name: /reprogramare consultație/i })).toBeInTheDocument();
    expect(screen.getByText(/alegeți un nou interval orar disponibil/i)).toBeInTheDocument();

    // Close button
    const closeButton = screen.getByRole('button', { name: '✕' });
    await user.click(closeButton);

    expect(screen.queryByRole('heading', { level: 3, name: /reprogramare consultație/i })).not.toBeInTheDocument();
  });

  it('displays empty state when user has no appointments', async () => {
    server.use(
      http.get('/api/appointments/my-patient', () => {
        return HttpResponse.json([]);
      }),
    );

    renderPage();

    expect(await screen.findByText(/nu ai nicio programare viitoare/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /caută un medic/i })).toBeInTheDocument();
  });

  it('shows a failed list request and allows retry', async () => {
    server.use(http.get('/api/appointments/my-patient', () => new HttpResponse(null, { status: 500 }), { once: true }));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Nu am putut prelua programările.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reîncearcă' }));
    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();
  });

  it('does not request patient records for a doctor account', async () => {
    const request = vi.fn();
    server.use(http.get('/api/appointments/my-patient', () => {
      request();
      return HttpResponse.json([]);
    }));
    renderPage('doctor');
    expect(await screen.findByText('Această pagină este disponibilă pentru conturile de pacient.')).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it('only allows video entry for an eligible appointment in its time slot', () => {
    const appointment = {
      id: 'a1', status: 'CONFIRMED', type: 'ONLINE',
      startTime: '2026-11-18T08:00:00Z', endTime: '2026-11-18T08:20:00Z',
      videoRoomUrl: 'https://medconnect.daily.co/medconnect-room-1',
    } as const;
    const start = Date.parse(appointment.startTime);
    expect(videoAvailability(appointment, start)).toBe('available');
    expect(videoAvailability(appointment, start - 10 * 60_000 - 1)).toBe('early');
    expect(videoAvailability(appointment, Date.parse(appointment.endTime))).toBe('ended');
    expect(videoAvailability({ ...appointment, status: 'PENDING' }, start)).toBe('pending');
    expect(videoAvailability({ ...appointment, type: 'IN_PERSON' }, start)).toBe('in-person');
    expect(videoAvailability({ ...appointment, videoRoomUrl: 'https://daily.co.example.org/medconnect-room-1' }, start)).toBe('missing-room');
  });
});
