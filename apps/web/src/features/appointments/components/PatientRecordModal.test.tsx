import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { PatientRecordModal } from './PatientRecordModal';

function renderModal(onClose = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <PatientRecordModal
        appointmentId="apt-1"
        patientName="Ion Popescu"
        token="tok"
        onClose={onClose}
      />
    </QueryClientProvider>,
  );
}

describe('PatientRecordModal', () => {
  it('displays allergies, chronic conditions and medications for the patient', async () => {
    server.use(
      http.get('/api/appointments/apt-1/patient-record', () =>
        HttpResponse.json({
          allergies: ['Penicilină'],
          chronicConditions: ['Hipertensiune'],
          currentMedications: ['Aspenter 75mg'],
          updatedAt: '2026-12-01T10:00:00.000Z',
        }),
      ),
    );

    renderModal();
    expect(screen.getByText(/se încarcă dosarul medical/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Penicilină')).toBeInTheDocument();
    });
    expect(screen.getByText('Hipertensiune')).toBeInTheDocument();
    expect(screen.getByText('Aspenter 75mg')).toBeInTheDocument();
  });

  it('displays empty state when patient has no medical record entries', async () => {
    server.use(
      http.get('/api/appointments/apt-1/patient-record', () =>
        HttpResponse.json({
          allergies: [],
          chronicConditions: [],
          currentMedications: [],
          updatedAt: null,
        }),
      ),
    );

    renderModal();
    expect(
      await screen.findByText(/pacientul nu are date înregistrate în dosarul medical/i),
    ).toBeInTheDocument();
  });

  it('shows error state and allows retry when request fails', async () => {
    const user = userEvent.setup();
    let calls = 0;
    server.use(
      http.get('/api/appointments/apt-1/patient-record', () => {
        calls += 1;
        if (calls === 1) {
          return HttpResponse.json({ message: 'Forbidden' }, { status: 403 });
        }
        return HttpResponse.json({
          allergies: ['Polen'],
          chronicConditions: [],
          currentMedications: [],
          updatedAt: null,
        });
      }),
    );

    renderModal();
    expect(await screen.findByText(/nu am putut încărca dosarul medical/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /reîncearcă/i }));
    expect(await screen.findByText('Polen')).toBeInTheDocument();
  });
});
