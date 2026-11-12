import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DayOfWeek } from '@medconnect/shared';
import { server } from '@/mocks/server';
import { authApi } from '../auth/api/authApi';
import { AuthProvider } from '../auth/context/AuthContext';
import { scheduleApi } from './scheduleApi';
import { WeeklySchedulePage } from './WeeklySchedulePage';

const endpoint = '/api/doctors/me/weekly-schedule';

async function signIn() {
  const session = await authApi.login({ email: 'doctor@medconnect.org', password: 'ValidPassword123' });
  localStorage.setItem('medconnect_auth', JSON.stringify(session));
  return session.token ?? null;
}

function renderSchedule() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider><MemoryRouter><WeeklySchedulePage /></MemoryRouter></AuthProvider>
    </QueryClientProvider>,
  );
}

function fillInterval(day: string, number: number, start: string, end: string) {
  fireEvent.change(screen.getByLabelText(`De la — ${day}, intervalul ${number}`), { target: { value: start } });
  fireEvent.change(screen.getByLabelText(`Până la — ${day}, intervalul ${number}`), { target: { value: end } });
}

const save = () => screen.getByRole('button', { name: 'Salvează programul' });
const add = (day: string) => screen.getByRole('button', { name: `Adaugă interval — ${day}` });

describe('Weekly schedule', () => {
  it('prompts guests to sign in and blocks other roles without loading the schedule', async () => {
    const get = vi.fn(() => HttpResponse.json([]));
    server.use(http.get(endpoint, get));
    const guest = renderSchedule();
    expect(screen.getByRole('link', { name: 'Autentifică-te' })).toHaveAttribute('href', '/login');
    guest.unmount();

    for (const role of ['patient', 'admin']) {
      localStorage.setItem('medconnect_auth', JSON.stringify({ user: { id: 'other', role } }));
      const view = renderSchedule();
      expect(await screen.findByRole('alert')).toHaveTextContent('Programul de lucru poate fi editat doar de medici.');
      expect(screen.queryByRole('button', { name: 'Salvează programul' })).not.toBeInTheDocument();
      view.unmount();
    }
    expect(get).not.toHaveBeenCalled();
  });

  it('loads, edits multiple days, saves and reloads persisted intervals', async () => {
    const token = await signIn();
    await scheduleApi.update({ slots: [{ dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '12:00' }] }, token);
    const user = userEvent.setup();
    const first = renderSchedule();
    expect(await screen.findByLabelText('De la — Luni, intervalul 1')).toHaveValue('09:00');
    expect(screen.getAllByText('Zi liberă')).toHaveLength(6);
    await user.click(add('Luni'));
    fillInterval('Luni', 2, '14:00', '18:00');
    await user.click(add('Marți'));
    fillInterval('Marți', 1, '08:00', '11:00');
    await user.click(save());
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toHaveAttribute('role', 'status');
    first.unmount();

    renderSchedule();
    expect(await screen.findByLabelText('De la — Luni, intervalul 1')).toHaveValue('09:00');
    expect(screen.getByLabelText('De la — Luni, intervalul 2')).toHaveValue('14:00');
    expect(screen.getByLabelText('Până la — Marți, intervalul 1')).toHaveValue('11:00');
    expect(screen.getAllByText('Zi liberă')).toHaveLength(5);
  });

  it.each([
    ['', '10:00', 'De la', 'Format oră invalid (HH:mm)'],
    ['10:00', '', 'Până la', 'Format oră invalid (HH:mm)'],
    ['12:00', '09:00', 'Până la', 'Ora de final trebuie să fie după ora de început'],
    ['09:00', '09:00', 'Până la', 'Ora de final trebuie să fie după ora de început'],
    ['09:07', '10:00', 'De la', 'Minutele trebuie să fie multiplu de 5'],
  ])('blocks invalid interval %s–%s and associates its error with the field', async (start, end, field, message) => {
    const put = vi.fn(() => HttpResponse.json([]));
    server.use(http.put(endpoint, put));
    await signIn();
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('button', { name: 'Adaugă interval — Luni' });
    await user.click(add('Luni'));
    fillInterval('Luni', 1, start, end);
    await user.click(save());
    const input = screen.getByLabelText(`${field} — Luni, intervalul 1`);
    await waitFor(() => expect(input).toHaveAccessibleDescription(message));
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(put).not.toHaveBeenCalled();
  });

  it('blocks overlapping intervals and clears the cross-field error after correction', async () => {
    const put = vi.fn(async ({ request }: { request: Request }) => {
      const body = await request.json() as { slots: unknown[] };
      return HttpResponse.json(body.slots);
    });
    server.use(http.put(endpoint, put));
    await signIn();
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('button', { name: 'Adaugă interval — Luni' });
    await user.click(add('Luni'));
    fillInterval('Luni', 1, '10:00', '14:00');
    await user.click(add('Luni'));
    fillInterval('Luni', 2, '08:00', '11:00');
    await user.click(save());
    const message = 'Intervalele din aceeași zi nu se pot suprapune';
    await waitFor(() => expect(screen.getByLabelText('De la — Luni, intervalul 1')).toHaveAccessibleDescription(message));
    expect(put).not.toHaveBeenCalled();

    // Editing the other interval must also clear the overlap error on the first one.
    fireEvent.change(screen.getByLabelText('Până la — Luni, intervalul 2'), { target: { value: '10:00' } });
    await waitFor(() => expect(screen.queryByText(message)).not.toBeInTheDocument());
    await user.click(save());
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toBeInTheDocument();
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('allows adjacent intervals and the same hours on different days', async () => {
    await signIn();
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('button', { name: 'Adaugă interval — Luni' });
    await user.click(add('Luni'));
    fillInterval('Luni', 1, '09:00', '12:00');
    await user.click(add('Luni'));
    fillInterval('Luni', 2, '12:00', '15:00');
    await user.click(add('Marți'));
    fillInterval('Marți', 1, '09:00', '12:00');
    await user.click(save());
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toBeInTheDocument();
  });

  it('can remove every interval and persist all days off', async () => {
    const token = await signIn();
    await scheduleApi.update({ slots: [{ dayOfWeek: DayOfWeek.SUNDAY, startTime: '09:00', endTime: '10:00' }] }, token);
    const user = userEvent.setup();
    renderSchedule();
    await user.click(await screen.findByRole('button', { name: 'Șterge intervalul 1 — Duminică' }));
    await user.click(save());
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toBeInTheDocument();
    expect(await scheduleApi.get(token)).toEqual([]);
    expect(screen.getAllByText('Zi liberă')).toHaveLength(7);
  });

  it('retains edits after a failed save and lets the doctor retry', async () => {
    await signIn();
    let attempts = 0;
    const put = vi.fn(async ({ request }: { request: Request }) => {
      if (++attempts === 1) return HttpResponse.json({ message: 'Serviciul este indisponibil.' }, { status: 503 });
      const body = await request.json() as { slots: unknown[] };
      return HttpResponse.json(body.slots);
    });
    server.use(http.put(endpoint, put));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('button', { name: 'Adaugă interval — Luni' });
    await user.click(add('Luni'));
    fillInterval('Luni', 1, '09:00', '12:00');
    await user.click(save());
    expect(await screen.findByRole('alert')).toHaveTextContent('Serviciul este indisponibil.');
    expect(screen.getByLabelText('De la — Luni, intervalul 1')).toHaveValue('09:00');
    await user.click(save());
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toBeInTheDocument();
  });

  it('offers a retry after a failed load instead of showing an empty editable form', async () => {
    let attempts = 0;
    const get = vi.fn(() => ++attempts === 1
      ? HttpResponse.json({ message: 'Unavailable' }, { status: 503 })
      : HttpResponse.json([]));
    server.use(http.get(endpoint, get));
    await signIn();
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('alert');
    expect(screen.queryByRole('button', { name: 'Salvează programul' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reîncearcă' }));
    expect(await screen.findByRole('button', { name: 'Salvează programul' })).toBeInTheDocument();
  });

  it('locks the form during saving and prevents duplicate submissions', async () => {
    await signIn();
    let finishSave: () => void = () => {};
    const pendingSave = new Promise<void>((resolve) => { finishSave = resolve; });
    const put = vi.fn(async () => { await pendingSave; return HttpResponse.json([]); });
    server.use(http.put(endpoint, put));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByRole('button', { name: 'Salvează programul' });
    await user.click(save());
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(add('Luni')).toBeDisabled();
    const saving = screen.getByRole('button', { name: 'Se salvează…' });
    expect(saving).toBeDisabled();
    await user.click(saving);
    finishSave();
    expect(await screen.findByText('Programul de lucru a fost salvat.')).toBeInTheDocument();
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('the mock rejects invalid updates while preserving the saved schedule', async () => {
    const token = await signIn();
    const slots = [{ dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '12:00' }];
    await scheduleApi.update({ slots }, token);
    await expect(scheduleApi.update({ slots: [...slots, { ...slots[0], startTime: '11:00' }] }, token))
      .rejects.toMatchObject({ status: 400 });
    expect(await scheduleApi.get(token)).toEqual(slots);
  });

  it('the mock enforces authenticated doctor access', async () => {
    await expect(scheduleApi.get(null)).rejects.toMatchObject({ status: 401 });
    const patient = await authApi.login({ email: 'patient@medconnect.org', password: 'ValidPassword123' });
    await expect(scheduleApi.get(patient.token ?? null)).rejects.toMatchObject({ status: 403 });
    await expect(scheduleApi.update({ slots: [] }, patient.token ?? null)).rejects.toMatchObject({ status: 403 });
  });
});
