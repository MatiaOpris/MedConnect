import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi } from 'vitest';
import { createAppointment, createPaymentSetupIntent } from '../appointmentApi';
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

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn().mockResolvedValue({ confirmCardPayment: vi.fn().mockResolvedValue({}) }) }));
vi.mock('@stripe/react-stripe-js', () => ({
  CardNumberElement: () => <div aria-label="test card number field" />,
  CardExpiryElement: () => <div aria-label="test card expiry field" />,
  CardCvcElement: () => <div aria-label="test card security code field" />,
  Elements: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useStripe: () => ({ confirmCardSetup: vi.fn().mockResolvedValue({ setupIntent: { id: 'seti_test_1' } }) }),
  useElements: () => ({ getElement: () => ({}) }),
}));
vi.mock('../appointmentApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../appointmentApi')>()),
  getDoctorAvailability: vi.fn().mockRejectedValue(new Error('Availability API unavailable in this test')),
  createPaymentSetupIntent: vi.fn().mockResolvedValue({ setupIntentId: 'seti_test_1', clientSecret: 'seti_secret_test', publishableKey: 'pk_test_fake' }),
  createAppointment: vi.fn().mockResolvedValue({ id: 'appointment-test', startTime: '2030-01-01T09:00:00.000Z' }),
}));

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

  it('shows the test amount and pay-at-clinic choice for in-person bookings', async () => {
    const user = userEvent.setup();
    renderCalendar();
    await user.click(screen.getByRole('button', { name: /la cabinet/i }));
    await user.click(screen.getByRole('button', { name: /ora 09:00 - liber/i }));
    expect(screen.getByText('Total: 250 RON')).toBeInTheDocument();
    expect(screen.getByText(/plată la clinică/i)).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: /adaugă cardul și solicită/i })).toBeInTheDocument();
  });

  it('sets up a test method without charging and then submits the appointment request', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    renderCalendar({ onSuccess });

    const slotButton = await screen.findByRole('button', { name: /ora 09:00 - liber/i });
    await user.click(slotButton);

    await user.click(screen.getByRole('button', { name: /adaugă cardul și solicită/i }));
    expect(await screen.findByText(/cardul va fi debitat după aprobarea programării/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /salvează cardul/i }));

    await waitFor(() => {
      expect(screen.getByText(/programare realizată cu succes/i)).toBeInTheDocument();
    });
    expect(onSuccess).toHaveBeenCalled();
    expect(createPaymentSetupIntent).toHaveBeenCalledOnce();
    expect(createAppointment).toHaveBeenCalledWith(expect.objectContaining({ setupIntentId: 'seti_test_1', type: 'ONLINE' }));
  });
});
