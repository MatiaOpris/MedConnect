import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { server } from '@/mocks/server';
import { resetMockAppointments } from '@/mocks/handlers';
import { AppointmentsPage } from './AppointmentsPage';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/appointments']}>
        <AppointmentsPage />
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
    expect(screen.getByText('Videoconsultație Online')).toBeInTheDocument();
    expect(screen.getByText('Confirmată')).toBeInTheDocument();
    const callLink = screen.getByRole('link', { name: /intră în apel video/i });
    expect(callLink).toBeInTheDocument();
    expect(callLink).toHaveAttribute('target', '_blank');
    expect(callLink).toHaveAttribute('rel', 'noopener noreferrer');

    const openSpy = vi.spyOn(window, 'open').mockReturnValue({ focus: vi.fn() } as unknown as Window);
    await userEvent.setup().click(callLink);
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining('/call/'),
      '_blank',
      expect.stringContaining('width=1280,height=720'),
    );
    openSpy.mockRestore();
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
});
