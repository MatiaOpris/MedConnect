import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { DayOfWeek } from '@medconnect/shared';
import { server } from '@/mocks/server';
import { authApi } from '../auth/api/authApi';
import { AuthProvider } from '../auth/context/AuthContext';
import { WeeklySchedulePage } from './WeeklySchedulePage';
import { scheduleApi } from './scheduleApi';
import { timeOffApi, type TimeOffInput } from './timeOffApi';

const pause: TimeOffInput = { kind: 'breaks', data: { dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' } };
const leave: TimeOffInput = { kind: 'leaves', data: { startDate: '2099-01-10', endDate: '2099-01-12', reason: 'Concediu' } };
const panel = () => within(screen.getByRole('region', { name: 'Pauze și concedii' }));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const addBreak = () => panel().getByRole('button', { name: 'Adaugă pauză' });
const addLeave = () => panel().getByRole('button', { name: 'Adaugă concediu' });
async function signIn(role = 'doctor') {
  const session = await authApi.login({ email: `${role}@medconnect.org`, password: 'ValidPassword123' });
  localStorage.setItem('medconnect_auth', JSON.stringify(session)); return session.token ?? null;
}
function renderSchedule() {
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AuthProvider><WeeklySchedulePage /></AuthProvider></MemoryRouter></QueryClientProvider>);
}

it('adds breaks and single-day leave through existing routes, persists across remount and preserves weekly hours', async () => {
  const token = await signIn(); const slots = [{ dayOfWeek: DayOfWeek.MONDAY, startTime: '09:00', endTime: '17:00' }];
  await scheduleApi.update({ slots }, token); const user = userEvent.setup(); const view = renderSchedule();
  await screen.findByLabelText('Început pauză'); change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00');
  await user.click(addBreak()); await screen.findByText('Pauza a fost adăugată.');
  change('Prima zi de concediu', '2099-01-10'); change('Ultima zi de concediu', '2099-01-10'); change('Motivul concediului (opțional)', 'Liber');
  await user.click(addLeave()); await screen.findByText('Concediul a fost adăugat.'); view.unmount(); renderSchedule();
  expect(await screen.findByRole('list', { name: 'Lista pauzelor' })).toHaveTextContent('Luni, 12:00–13:00');
  expect(panel().getByRole('list', { name: 'Lista concediilor' })).toHaveTextContent('10.01.2099 – 10.01.2099');
  expect(await scheduleApi.get(token)).toEqual(slots);
  await scheduleApi.update({ slots }, token); expect((await timeOffApi.list(token)).leaves).toHaveLength(1);
});

it.each([pause, leave])('confirms deletion of $kind and supports cancel/Escape without deleting', async (input) => {
  const token = await signIn(); await timeOffApi.create(input, token); const user = userEvent.setup(); renderSchedule();
  const trigger = await screen.findByRole('button', { name: /^Șterge —/ }); await user.click(trigger);
  expect((await timeOffApi.list(token))[input.kind]).toHaveLength(1); expect(panel().getByRole('button', { name: 'Păstrează' })).toHaveFocus();
  await user.click(panel().getByRole('button', { name: 'Păstrează' })); expect(trigger).toHaveFocus();
  await user.click(trigger); await user.keyboard('{Escape}'); expect(panel().queryByRole('group', { name: /^Confirmare ștergere/ })).not.toBeInTheDocument();
  await user.click(trigger); await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' }));
  await screen.findByText('Intervalul a fost șters.'); expect((await timeOffApi.list(token))[input.kind]).toEqual([]);
});

it('blocks invalid times, overlapping breaks, reversed dates and past leave beside the appropriate field', async () => {
  const token = await signIn(); await timeOffApi.create(pause, token);
  const post = vi.fn(() => HttpResponse.json({})); server.use(http.post('/api/doctors/me/breaks', post), http.post('/api/doctors/me/leaves', post));
  const user = userEvent.setup(); renderSchedule(); await screen.findByLabelText('Început pauză');
  change('Început pauză', '14:00'); change('Sfârșit pauză', '13:00'); await user.click(addBreak());
  expect(screen.getByLabelText('Sfârșit pauză')).toHaveAccessibleDescription('Ora de final trebuie să fie după ora de început.');
  change('Început pauză', '12:05'); change('Sfârșit pauză', '12:30'); await user.click(addBreak());
  expect(screen.getByLabelText('Sfârșit pauză')).toHaveAccessibleDescription('Pauza se suprapune cu o pauză existentă.');
  change('Prima zi de concediu', '2099-01-12'); change('Ultima zi de concediu', '2099-01-10'); await user.click(addLeave());
  expect(screen.getByLabelText('Ultima zi de concediu')).toHaveAccessibleDescription('Ultima zi nu poate fi înaintea primei zile.');
  change('Prima zi de concediu', '2000-01-01'); change('Ultima zi de concediu', '2000-01-02'); await user.click(addLeave());
  expect(screen.getByLabelText('Ultima zi de concediu')).toHaveAccessibleDescription('Concediul nu poate avea ultima zi în trecut.'); expect(post).not.toHaveBeenCalled();
});

it('retains failed additions and deletions for retry', async () => {
  await signIn(); server.use(http.post('/api/doctors/me/breaks', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  const user = userEvent.setup(); renderSchedule(); await screen.findByLabelText('Început pauză');
  change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00'); await user.click(addBreak());
  expect(await panel().findByRole('alert')).toHaveTextContent('Datele sunt păstrate'); expect(screen.getByLabelText('Început pauză')).toHaveValue('12:00');
  await user.click(addBreak()); await screen.findByText('Pauza a fost adăugată.');
  server.use(http.delete('/api/doctors/me/breaks/:id', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  await user.click(panel().getByRole('button', { name: /^Șterge —/ })); await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' }));
  expect(await panel().findByRole('alert')).toHaveTextContent('Intervalul nu a putut fi șters.'); expect(panel().getByRole('list', { name: 'Lista pauzelor' })).toBeInTheDocument();
  await user.click(panel().getByRole('button', { name: 'Confirmă ștergerea' })); await screen.findByText('Intervalul a fost șters.');
});

it('blocks forms after a failed list load and offers a retry', async () => {
  await signIn(); server.use(http.get('/api/doctors/me/leaves', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  renderSchedule(); await panel().findByRole('alert'); expect(panel().queryByRole('button', { name: 'Adaugă pauză' })).not.toBeInTheDocument();
  await userEvent.setup().click(panel().getByRole('button', { name: 'Reîncarcă pauzele și concediile' })); expect(await screen.findByLabelText('Început pauză')).toBeInTheDocument();
});

it('prevents duplicate submissions while saving', async () => {
  await signIn(); let finish = () => {}; const pending = new Promise<void>((resolve) => { finish = resolve; });
  const post = vi.fn(async () => { await pending; return HttpResponse.json({ ...pause.data, id: 'saved' }); }); server.use(http.post('/api/doctors/me/breaks', post));
  const user = userEvent.setup(); renderSchedule(); await screen.findByLabelText('Început pauză'); change('Început pauză', '12:00'); change('Sfârșit pauză', '13:00'); await user.click(addBreak());
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1)); expect(addBreak()).toBeDisabled(); expect(addLeave()).toBeDisabled();
  await user.click(addBreak()); finish(); await screen.findByText('Pauza a fost adăugată.'); expect(post).toHaveBeenCalledTimes(1);
});

it('hides other roles and the mock enforces access, ownership and date validation', async () => {
  await expect(timeOffApi.list(null)).rejects.toMatchObject({ status: 401 });
  const patient = await signIn('patient'); const view = renderSchedule(); expect(screen.queryByRole('region', { name: 'Pauze și concedii' })).not.toBeInTheDocument(); view.unmount();
  await expect(timeOffApi.create(pause, patient)).rejects.toMatchObject({ status: 403 });
  const token = await signIn(); const saved = await timeOffApi.create(pause, token); await expect(timeOffApi.create(pause, token)).rejects.toMatchObject({ status: 409 });
  await expect(timeOffApi.create({ kind: 'leaves', data: { startDate: '2099-02-30', endDate: '2099-03-01' } }, token)).rejects.toMatchObject({ status: 400 });
  const users = JSON.parse(localStorage.getItem('medconnect_mock_db_users')!) as object[];
  localStorage.setItem('medconnect_mock_db_users', JSON.stringify([...users, { id: 'other-doctor', role: 'doctor' }]));
  const other = 'mock-jwt-token-other-doctor-123'; expect((await timeOffApi.list(other)).breaks).toEqual([]); await expect(timeOffApi.remove('breaks', saved.item.id, other)).rejects.toMatchObject({ status: 404 });
});

it('keeps saved data if browser storage fails', async () => {
  const token = await signIn(); const saved = await timeOffApi.create(pause, token);
  const spy = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('Storage full'); });
  try { await expect(timeOffApi.create(leave, token)).rejects.toMatchObject({ status: 503 }); await expect(timeOffApi.remove('breaks', saved.item.id, token)).rejects.toMatchObject({ status: 503 }); }
  finally { spy.mockRestore(); }
  expect((await timeOffApi.list(token)).breaks).toEqual([saved.item]);
});
