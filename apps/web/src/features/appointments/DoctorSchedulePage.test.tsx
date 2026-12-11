import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { resetMockAppointments } from '@/mocks/handlers';
import { AuthProvider } from '../auth/context/AuthContext';
import { DoctorSchedulePage } from './DoctorSchedulePage';
import { updateDoctorAppointment, type DoctorAppointment } from './doctorAppointmentApi';

vi.mock('@/components/video/VideoCall', () => ({ VideoCall: () => null }));

const token = 'mock-jwt-token-user-doctor-1-1';
const fixtures: DoctorAppointment[] = [
  { id: 'pending', status: 'PENDING', type: 'IN_PERSON', price: 180, currency: 'ron', startTime: '2030-01-01T22:30:00Z', endTime: '2030-01-01T23:00:00Z', patient: { firstName: 'Ana', lastName: 'Popescu' }, specialty: { name: 'Cardiologie' } },
  { id: 'confirmed', status: 'CONFIRMED', type: 'IN_PERSON', paymentStatus: 'PAID', price: 180, currency: 'ron', startTime: '2030-01-01T08:00:00Z', endTime: '2030-01-01T08:30:00Z', patient: { firstName: 'Mihai', lastName: 'Ionescu' }, specialty: { name: 'Cardiologie' } },
  { id: 'rejected', status: 'REJECTED', type: 'ONLINE', price: 180, currency: 'ron', startTime: '2030-01-02T08:00:00Z', endTime: '2030-01-02T08:30:00Z', patient: { firstName: 'Dan', lastName: 'Popa' }, specialty: { name: 'Cardiologie' }, cancellationReason: 'Indisponibil' },
  { id: 'cancelled', status: 'CANCELLED', type: 'IN_PERSON', price: 180, currency: 'ron', startTime: '2020-01-02T08:00:00Z', endTime: '2020-01-02T08:30:00Z', patient: { firstName: 'Ioana', lastName: 'Popa' }, specialty: { name: 'Cardiologie' } },
  { id: 'completed', status: 'COMPLETED', type: 'IN_PERSON', price: 180, currency: 'ron', startTime: '2020-01-01T08:00:00Z', endTime: '2020-01-01T08:30:00Z', patient: { firstName: 'Elena', lastName: 'Popa' }, specialty: { name: 'Cardiologie' } },
];

function renderPage(role: string | null = 'doctor') {
  if (role) localStorage.setItem('medconnect_auth', JSON.stringify({
    user: { id: `user-${role}-1`, role, email: `${role}@medconnect.org` }, token,
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><AuthProvider><DoctorSchedulePage /></AuthProvider></MemoryRouter></QueryClientProvider>);
}

describe('Doctor appointments', () => {
  beforeEach(() => resetMockAppointments());

  it('filters every status and combines it with the Bucharest calendar date, including UTC day boundaries', async () => {
    server.use(http.get('/api/appointments/my-doctor', () => HttpResponse.json(fixtures)));
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('heading', { name: 'Ana Popescu' });
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Elena Popa');
    const names = { PENDING: 'Ana Popescu', CONFIRMED: 'Mihai Ionescu', REJECTED: 'Dan Popa', CANCELLED: 'Ioana Popa', COMPLETED: 'Elena Popa' };
    for (const [status, name] of Object.entries(names)) {
      await user.selectOptions(screen.getByLabelText('Stare'), status);
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
      expect(screen.getByRole('heading', { name })).toBeInTheDocument();
    }
    await user.selectOptions(screen.getByLabelText('Stare'), 'PENDING');
    fireEvent.change(screen.getByLabelText('Data programării'), { target: { value: '2030-01-01' } });
    expect(screen.getByText('Nu există programări pentru filtrele selectate.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Data programării'), { target: { value: '2030-01-02' } });
    expect(screen.getByRole('heading', { name: 'Ana Popescu' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Resetează filtrele' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  it('confirms a pending appointment and keeps feedback visible when the active filter removes the row', async () => {
    const user = userEvent.setup();
    const view = renderPage();
    await screen.findByRole('button', { name: 'Confirmă' });
    await user.selectOptions(screen.getByLabelText('Stare'), 'PENDING');
    await user.click(screen.getByRole('button', { name: 'Confirmă' }));
    expect(await screen.findByText('Programarea pentru Sarah Connor a fost confirmată.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('button', { name: 'Confirmă' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Stare'), 'CONFIRMED');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    view.unmount();
    renderPage();
    await screen.findByRole('list');
    expect(screen.queryByRole('button', { name: 'Confirmă' })).not.toBeInTheDocument();
  });

  it('allows cancelling refusal, then submits an optional reason and updates the status', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Refuză' }));
    await user.type(screen.getByLabelText('Motivul refuzului (opțional)'), 'Nu sunt disponibil');
    await user.click(screen.getByRole('button', { name: 'Renunță' }));
    expect(screen.queryByLabelText('Motivul refuzului (opțional)')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refuză' }));
    expect(screen.getByLabelText('Motivul refuzului (opțional)')).toHaveValue('');
    await user.type(screen.getByLabelText('Motivul refuzului (opțional)'), '  Nu sunt disponibil  ');
    await user.click(screen.getByRole('button', { name: 'Confirmă refuzul' }));
    expect(await screen.findByText('Programarea pentru Sarah Connor a fost refuzată.')).toHaveAttribute('role', 'status');
    expect(await screen.findByText('Motivul refuzului — Nu sunt disponibil')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirmă' })).not.toBeInTheDocument();
  });

  it('lets the doctor reschedule a confirmed appointment', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.selectOptions(await screen.findByLabelText('Stare'), 'CONFIRMED');
    await user.click(screen.getByRole('button', { name: 'Modifică data' }));
    await user.type(screen.getByLabelText('Noua dată și oră'), '2030-01-03T11:00');
    await user.click(screen.getByRole('button', { name: 'Salvează modificarea' }));
    expect(await screen.findByText('Programarea pentru Sarah Connor a fost reprogramată.')).toHaveAttribute('role', 'status');
    expect(screen.queryByLabelText('Noua dată și oră')).not.toBeInTheDocument();
  });

  it('lets the doctor cancel a confirmed appointment', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.selectOptions(await screen.findByLabelText('Stare'), 'CONFIRMED');
    await user.click(screen.getByRole('button', { name: 'Anulează programarea' }));
    expect(await screen.findByText('Programarea pentru Sarah Connor a fost anulată.')).toHaveAttribute('role', 'status');
  });

  it('keeps the reason after a failed action and lets the doctor retry', async () => {
    server.use(http.patch('/api/appointments/demo-pending/reject', () => HttpResponse.json({}, { status: 503 }), { once: true }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Refuză' }));
    await user.type(screen.getByLabelText('Motivul refuzului (opțional)'), 'Revin mâine');
    await user.click(screen.getByRole('button', { name: 'Confirmă refuzul' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Programarea nu a putut fi actualizată.');
    expect(screen.getByLabelText('Motivul refuzului (opțional)')).toHaveValue('Revin mâine');
    await user.click(screen.getByRole('button', { name: 'Confirmă refuzul' }));
    expect(await screen.findByText('Programarea pentru Sarah Connor a fost refuzată.')).toBeInTheDocument();
  });

  it('prevents duplicate actions while a request is pending', async () => {
    let finish: () => void = () => {};
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const update = vi.fn(async () => { await pending; return HttpResponse.json({ id: 'demo-pending', status: 'CONFIRMED' }); });
    server.use(http.patch('/api/appointments/demo-pending/confirm', update));
    const user = userEvent.setup();
    renderPage();
    const button = await screen.findByRole('button', { name: 'Confirmă' });
    await user.click(button);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(button).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Refuză' })).toBeDisabled();
    await user.click(button);
    finish();
    await screen.findByText('Programarea pentru Sarah Connor a fost confirmată.');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('refreshes stale data after a conflict and explains why the action failed', async () => {
    server.use(http.patch('/api/appointments/demo-pending/confirm', () => {
      server.use(http.get('/api/appointments/my-doctor', () => HttpResponse.json([])));
      return HttpResponse.json({}, { status: 409 });
    }));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Confirmă' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Starea programării s-a schimbat.');
    expect(await screen.findByText('Nu ai programări.')).toBeInTheDocument();
  });

  it('shows a loading failure and retries without losing the filters', async () => {
    server.use(http.get('/api/appointments/my-doctor', () => HttpResponse.json({}, { status: 503 }), { once: true }));
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole('alert');
    await user.selectOptions(screen.getByLabelText('Stare'), 'PENDING');
    await user.click(screen.getByRole('button', { name: 'Încearcă din nou' }));
    await screen.findByRole('button', { name: 'Confirmă' });
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByLabelText('Stare')).toHaveValue('PENDING');
  });

  it('retains video access for eligible confirmed appointments and hides actions for other states', async () => {
    renderPage();
    await screen.findByRole('list');
    const buttons = screen.getAllByRole('button', { name: 'Intră în videoconsultație' });
    expect(buttons.filter((button) => !(button as HTMLButtonElement).disabled)).toHaveLength(1);
    for (const item of screen.getAllByRole('listitem')) {
      if (!within(item).queryByText('În așteptare')) expect(within(item).queryByRole('button', { name: 'Refuză' })).not.toBeInTheDocument();
    }
  });

  it.each([null, 'patient', 'admin'])('blocks %s access without requesting doctor data', async (role) => {
    const get = vi.fn(() => HttpResponse.json([]));
    server.use(http.get('/api/appointments/my-doctor', get));
    renderPage(role);
    if (!role) expect(screen.getByRole('link', { name: 'Autentificare' })).toHaveAttribute('href', '/login');
    else await screen.findByText('Această pagină este disponibilă pentru conturile de medic.');
    expect(get).not.toHaveBeenCalled();
  });

  it('mock actions enforce authentication, ownership, and pending status', async () => {
    await expect(updateDoctorAppointment('demo-pending', 'confirm', '', null)).rejects.toMatchObject({ status: 401 });
    await expect(updateDoctorAppointment('demo-pending', 'confirm', '', 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
    await expect(updateDoctorAppointment('app-1', 'confirm', '', token)).rejects.toMatchObject({ status: 403 });
    await expect(updateDoctorAppointment('missing', 'confirm', '', token)).rejects.toMatchObject({ status: 404 });
    await expect(updateDoctorAppointment('demo-confirmed', 'reject', '', token)).rejects.toMatchObject({ status: 409 });
    expect(await updateDoctorAppointment('demo-pending', 'reject', '', token)).toMatchObject({ status: 'REJECTED', cancellationReason: 'Refuzat de medic' });
    await expect(updateDoctorAppointment('demo-pending', 'confirm', '', token)).rejects.toMatchObject({ status: 409 });
  });
});
