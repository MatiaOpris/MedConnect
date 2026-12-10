import { render, screen, waitFor, within } from '@testing-library/react';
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

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/appointments']}>
        <AuthProvider><AppointmentsPage /></AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AppointmentsPage', () => {
  beforeEach(() => {
    resetMockAppointments();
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

  it('shows diagnosis, recommendations and the saved AI summary only in past appointment cards', async () => {
    const note = {
      diagnosis: 'Dermatită',
      recommendations: 'Aplică tratamentul recomandat.',
      aiSummary: 'Ai o iritație a pielii.\nUrmează tratamentul recomandat.',
    };
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([
      {
        id: 'completed', status: 'COMPLETED', type: 'IN_PERSON',
        startTime: '2020-01-01T10:00:00Z', endTime: '2020-01-01T10:30:00Z',
        doctor: { user: { firstName: 'Mara', lastName: 'Ionescu' } },
        specialty: { name: 'Dermatologie' }, price: 200, consultationNote: note,
      },
    ])));
    renderPage();
    await screen.findByText(/nu ai nicio programare viitoare/i);
    expect(screen.queryByRole('region', { name: 'Rezumat pe înțelesul tău (AI)' })).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(within(screen.getByRole('region', { name: 'Diagnostic' })).getByText(note.diagnosis)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Recomandări medicale' })).getByText(note.recommendations)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Rezumat pe înțelesul tău (AI)' })).toHaveTextContent(
      'Ai o iritație a pielii. Urmează tratamentul recomandat.',
    );
    expect(screen.getByRole('region', { name: 'Rezumat pe înțelesul tău (AI)' })).toHaveTextContent(
      /Sugestie orientativă, nu diagnostic/i,
    );
  });

  it.each([undefined, null, '', '   '])('keeps recommendations visible when the AI summary is %j', async (aiSummary) => {
    server.use(http.get('/api/appointments/my-patient', () => HttpResponse.json([
      {
        id: 'completed', status: 'COMPLETED', type: 'IN_PERSON',
        startTime: '2020-01-01T10:00:00Z', endTime: '2020-01-01T10:30:00Z',
        doctor: { user: { firstName: 'Mara', lastName: 'Ionescu' } },
        specialty: { name: 'Dermatologie' }, price: 200,
        consultationNote: { recommendations: 'Revino la control.', aiSummary },
      },
    ])));
    renderPage();
    await screen.findByText(/nu ai nicio programare viitoare/i);
    await userEvent.setup().click(screen.getByRole('button', { name: /istoric & anulate/i }));
    expect(screen.getByText('Revino la control.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Rezumat pe înțelesul tău (AI)' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Diagnostic' })).not.toBeInTheDocument();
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
