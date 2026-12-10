import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DayOfWeek } from '@medconnect/shared';
import { server } from '@/mocks/server';
import { authApi } from '../auth/api/authApi';
import { AuthProvider } from '../auth/context/AuthContext';
import { WeeklySchedulePage } from './WeeklySchedulePage';
import { scheduleExceptionsApi } from './scheduleExceptionsApi';
import { scheduleApi } from './scheduleApi';
import type { ScheduleExceptionInput } from './scheduleExceptions';

const endpoint = '/api/doctors/me/schedule-exceptions';
const pause: ScheduleExceptionInput = { kind: 'BREAK', dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' };
const leave: ScheduleExceptionInput = { kind: 'LEAVE', startDate: '2027-01-10', endDate: '2027-01-12' };
const panel = () => within(screen.getByRole('region', { name: 'Pauze și concedii' }));
const addBreak = () => panel().getByRole('button', { name: 'Adaugă pauză' });
const addLeave = () => panel().getByRole('button', { name: 'Adaugă concediu' });
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function signIn(role = 'doctor') {
  const session = await authApi.login({ email: `${role}@medconnect.org`, password: 'ValidPassword123' });
  localStorage.setItem('medconnect_auth', JSON.stringify(session));
  return session.token ?? null;
}

function renderSchedule() {
  return render(<QueryClientProvider client={new QueryClient()}>
    <AuthProvider><MemoryRouter><WeeklySchedulePage /></MemoryRouter></AuthProvider>
  </QueryClientProvider>);
}

beforeEach(() => vi.stubEnv('VITE_ENABLE_MSW', 'true'));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('Doctor breaks and leave', () => {
  it('adds breaks and single-day leave, persists across remount, and keeps work hours separate', async () => {
    const token = await signIn();
    const slots = [{ dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '17:00' }];
    await scheduleApi.update({ slots }, token);
    const user = userEvent.setup();
    const first = renderSchedule();
    await screen.findByLabelText('Început pauză');
    change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00');
    await user.click(addBreak());
    expect(await screen.findByText('Pauza a fost adăugată.')).toHaveAttribute('role', 'status');
    expect(panel().getByRole('list', { name: 'Lista pauzelor' })).toHaveTextContent('Luni, 12:00–13:00');
    change('Prima zi de concediu', '2027-01-10'); change('Ultima zi de concediu', '2027-01-10');
    await user.click(addLeave());
    await screen.findByText('Concediul a fost adăugat.');
    first.unmount();
    renderSchedule();
    expect(await screen.findByRole('list', { name: 'Lista concediilor' })).toHaveTextContent('10.01.2027 – 10.01.2027');
    expect(panel().getByRole('list', { name: 'Lista pauzelor' })).toHaveTextContent('Luni, 12:00–13:00');
    expect(await scheduleApi.get(token)).toEqual(slots);
    expect(await scheduleExceptionsApi.list(token)).toHaveLength(2);
  });

  it.each([pause, leave])('confirms deletion of $kind and supports cancel and Escape without deleting', async (input) => {
    const token = await signIn();
    await scheduleExceptionsApi.create(input, token);
    const user = userEvent.setup();
    renderSchedule();
    const trigger = await screen.findByRole('button', { name: input.kind === 'BREAK' ? /^Șterge pauza/ : /^Șterge concediul/ });
    await user.click(trigger);
    expect(await scheduleExceptionsApi.list(token)).toHaveLength(1);
    const keep = panel().getByRole('button', { name: 'Păstrează' });
    expect(keep).toHaveFocus();
    await user.click(keep);
    expect(trigger).toHaveFocus();
    expect(panel().queryByRole('group', { name: /^Confirmare ștergere/ })).not.toBeInTheDocument();
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(await scheduleExceptionsApi.list(token)).toHaveLength(1);
    await user.click(trigger);
    await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' }));
    await screen.findByText('Intervalul a fost șters.');
    expect(await scheduleExceptionsApi.list(token)).toEqual([]);
    expect(trigger).not.toBeInTheDocument();
  });

  it('associates invalid time, reversed dates and overlap errors with their fields without submitting', async () => {
    const token = await signIn();
    await scheduleExceptionsApi.create(pause, token);
    const post = vi.fn(() => HttpResponse.json({}));
    server.use(http.post(endpoint, post));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByLabelText('Început pauză');
    change('Început pauză', '14:00'); change('Sfârșit pauză', '13:00');
    await user.click(addBreak());
    expect(screen.getByLabelText('Sfârșit pauză')).toHaveAccessibleDescription('Ora de final trebuie să fie după ora de început.');
    expect(screen.getByLabelText('Sfârșit pauză')).toHaveFocus();
    change('Început pauză', '12:05'); change('Sfârșit pauză', '12:30');
    await user.click(addBreak());
    expect(screen.getByLabelText('Sfârșit pauză')).toHaveAccessibleDescription('Pauza se suprapune cu o pauză existentă.');
    change('Prima zi de concediu', '2027-01-12'); change('Ultima zi de concediu', '2027-01-10');
    await user.click(addLeave());
    expect(screen.getByLabelText('Ultima zi de concediu')).toHaveAccessibleDescription('Ultima zi nu poate fi înaintea primei zile.');
    expect(post).not.toHaveBeenCalled();
  });

  it('retains a failed creation for retry and never announces success before persistence', async () => {
    await signIn();
    let attempts = 0;
    server.use(http.post(endpoint, async ({ request }) => ++attempts === 1
      ? HttpResponse.json({ message: 'Salvarea a eșuat.' }, { status: 503 })
      : HttpResponse.json({ ...await request.json() as object, id: 'saved' }, { status: 201 })));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByLabelText('Început pauză');
    change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00');
    await user.click(addBreak());
    expect(await panel().findByRole('alert')).toHaveTextContent('Salvarea a eșuat.');
    expect(screen.getByLabelText('Început pauză')).toHaveValue('12:00');
    expect(panel().queryByText('Pauza a fost adăugată.')).not.toBeInTheDocument();
    await user.click(addBreak());
    await screen.findByText('Pauza a fost adăugată.');
    expect(screen.getByLabelText('Început pauză')).toHaveValue('');
  });

  it('retains the item after a failed deletion and lets the doctor retry', async () => {
    const token = await signIn();
    await scheduleExceptionsApi.create(leave, token);
    server.use(http.delete(`${endpoint}/:id`, () => HttpResponse.json({}, { status: 503 }), { once: true }));
    const user = userEvent.setup();
    renderSchedule();
    await user.click(await screen.findByRole('button', { name: /^Șterge concediul/ }));
    await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' }));
    expect(await panel().findByRole('alert')).toHaveTextContent('Intervalul nu a putut fi șters.');
    expect(await scheduleExceptionsApi.list(token)).toHaveLength(1);
    await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' }));
    await screen.findByText('Intervalul a fost șters.');
    expect(await scheduleExceptionsApi.list(token)).toEqual([]);
  });

  it('blocks editing after a load failure and offers a retry', async () => {
    await signIn();
    server.use(http.get(endpoint, () => HttpResponse.json({}, { status: 503 }), { once: true }));
    const user = userEvent.setup();
    renderSchedule();
    await panel().findByRole('alert');
    expect(panel().queryByRole('button', { name: 'Adaugă pauză' })).not.toBeInTheDocument();
    await user.click(panel().getByRole('button', { name: 'Reîncarcă pauzele și concediile' }));
    expect(await screen.findByLabelText('Început pauză')).toBeInTheDocument();
  });

  it('locks controls and prevents duplicate creates during a pending request', async () => {
    await signIn();
    let finish = () => {};
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const post = vi.fn(async () => { await pending; return HttpResponse.json({ ...pause, id: 'saved' }); });
    server.use(http.post(endpoint, post));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByLabelText('Început pauză');
    change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00');
    await user.click(addBreak());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(addBreak()).toBeDisabled(); expect(addLeave()).toBeDisabled();
    await user.click(addBreak());
    finish();
    await screen.findByText('Pauza a fost adăugată.');
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('locks confirmation and prevents duplicate deletes during a pending request', async () => {
    const token = await signIn();
    const saved = await scheduleExceptionsApi.create(pause, token);
    let finish = () => {};
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const remove = vi.fn(async () => { await pending; return HttpResponse.json({ id: saved.id }); });
    server.use(http.delete(`${endpoint}/:id`, remove));
    const user = userEvent.setup();
    renderSchedule();
    await user.click(await screen.findByRole('button', { name: /^Șterge pauza/ }));
    const confirm = panel().getByRole('button', { name: 'Confirmă ștergerea' });
    await user.click(confirm);
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(confirm).toBeDisabled(); expect(panel().getByRole('button', { name: 'Păstrează' })).toBeDisabled();
    await user.click(confirm);
    finish();
    await screen.findByText('Intervalul a fost șters.');
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('hides the feature from guests and other roles without fetching their exceptions', async () => {
    const get = vi.fn(() => HttpResponse.json([]));
    server.use(http.get(endpoint, get));
    const guest = renderSchedule();
    expect(screen.queryByRole('region', { name: 'Pauze și concedii' })).not.toBeInTheDocument();
    guest.unmount();
    for (const role of ['patient', 'admin']) {
      await signIn(role);
      const view = renderSchedule();
      expect(screen.queryByRole('region', { name: 'Pauze și concedii' })).not.toBeInTheDocument();
      view.unmount();
    }
    expect(get).not.toHaveBeenCalled();
  });

  it('does not call an unimplemented backend when MSW is disabled', async () => {
    vi.stubEnv('VITE_ENABLE_MSW', 'false');
    const get = vi.fn(() => HttpResponse.json([]));
    server.use(http.get(endpoint, get));
    await signIn();
    renderSchedule();
    expect(await screen.findByText('Gestionarea pauzelor și concediilor nu este disponibilă momentan.')).toBeInTheDocument();
    expect(panel().queryByRole('button', { name: 'Adaugă pauză' })).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('mock enforces roles, ownership, validation and overlaps', async () => {
    for (const token of [null, await signIn('patient'), await signIn('admin')]) {
      const status = token ? 403 : 401;
      await expect(scheduleExceptionsApi.list(token)).rejects.toMatchObject({ status });
      await expect(scheduleExceptionsApi.create(pause, token)).rejects.toMatchObject({ status });
      await expect(scheduleExceptionsApi.remove('unknown', token)).rejects.toMatchObject({ status });
    }
    const token = await signIn();
    await scheduleExceptionsApi.create(pause, token);
    await expect(scheduleExceptionsApi.create({ ...pause, endTime: '11:00' }, token)).rejects.toMatchObject({ status: 400 });
    await expect(scheduleExceptionsApi.create(pause, token)).rejects.toMatchObject({ status: 409 });
    await expect(scheduleExceptionsApi.remove('unknown', token)).rejects.toMatchObject({ status: 404 });
    const users = JSON.parse(localStorage.getItem('medconnect_mock_db_users')!) as object[];
    localStorage.setItem('medconnect_mock_db_users', JSON.stringify([...users, { id: 'other-doctor', role: 'doctor' }]));
    const otherToken = 'mock-jwt-token-other-doctor-123';
    expect(await scheduleExceptionsApi.list(otherToken)).toEqual([]);
    const [saved] = await scheduleExceptionsApi.list(token);
    await expect(scheduleExceptionsApi.remove(saved.id, otherToken)).rejects.toMatchObject({ status: 404 });
    expect(await scheduleExceptionsApi.list(token)).toHaveLength(1);
  });

  it('mock reports storage failures without losing the saved list', async () => {
    const token = await signIn();
    const saved = await scheduleExceptionsApi.create(pause, token);
    const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Storage full'); });
    await expect(scheduleExceptionsApi.create(leave, token)).rejects.toMatchObject({ status: 503 });
    await expect(scheduleExceptionsApi.remove(saved.id, token)).rejects.toMatchObject({ status: 503 });
    spy.mockRestore();
    expect(await scheduleExceptionsApi.list(token)).toEqual([saved]);
  });
});
