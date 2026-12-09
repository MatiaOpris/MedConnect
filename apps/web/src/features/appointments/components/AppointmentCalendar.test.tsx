import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi } from 'vitest';
import { AppointmentCalendar } from './AppointmentCalendar';
import type { DoctorProfileDetails } from '../../doctors/doctorProfileApi';

const mockDoctor: DoctorProfileDetails = {
  id: 'doc-1',
  clinicName: 'CardioMed Center',
  city: 'București',
  experienceYears: 10,
  bio: 'Specialist cardiologie.',
  user: { firstName: 'Andrei', lastName: 'Popescu' },
  specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
  consultationTypes: [
    { type: 'ONLINE', durationMinutes: 20, price: 180 },
    { type: 'IN_PERSON', durationMinutes: 30, price: 250 },
  ],
  weeklySchedules: [
    { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '17:00' },
    { dayOfWeek: 'TUESDAY', startTime: '09:00', endTime: '17:00' },
    { dayOfWeek: 'WEDNESDAY', startTime: '09:00', endTime: '17:00' },
    { dayOfWeek: 'THURSDAY', startTime: '09:00', endTime: '17:00' },
    { dayOfWeek: 'FRIDAY', startTime: '09:00', endTime: '17:00' },
  ],
};

function renderCalendar(props = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AppointmentCalendar doctor={mockDoctor} {...props} />
    </QueryClientProvider>,
  );
}

describe('AppointmentCalendar', () => {
  it('renders consultation type options, day selector and time slots', () => {
    renderCalendar();

    expect(screen.getByText('Online (Video)')).toBeInTheDocument();
    expect(screen.getByText('La cabinet')).toBeInTheDocument();
    expect(screen.getByText(/alege ziua consultației/i)).toBeInTheDocument();
    expect(screen.getByText(/sloturi orare disponibile/i)).toBeInTheDocument();
  });

  it('selects a time slot and shows booking summary', async () => {
    const user = userEvent.setup();
    renderCalendar();

    // Find first available slot button (e.g. 09:00)
    const slotButton = await screen.findByRole('button', { name: /ora 09:00 - liber/i });
    expect(slotButton).toBeEnabled();

    await user.click(slotButton);

    expect(screen.getByText('Sumar Rezervare')).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Andrei Popescu/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirmă programarea/i })).toBeInTheDocument();
  });

  it('submits booking and displays confirmation message', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderCalendar({ onSuccess });

    const slotButton = await screen.findByRole('button', { name: /ora 09:00 - liber/i });
    await user.click(slotButton);

    const confirmButton = screen.getByRole('button', { name: /confirmă programarea/i });
    await user.click(confirmButton);

    await waitFor(() => {
      expect(screen.getByText(/programare realizată cu succes/i)).toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalled();
  });
});
