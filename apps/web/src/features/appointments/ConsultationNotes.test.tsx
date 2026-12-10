import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { resetMockAppointments } from '@/mocks/handlers';
import { fetchApi } from '@/services/api';
import { AuthProvider } from '../auth/context/AuthContext';
import { DoctorSchedulePage } from './DoctorSchedulePage';
import { getConsultationNote, saveConsultationNote } from './doctorAppointmentApi';

vi.mock('@/components/video/VideoCall', () => ({ VideoCall: () => null }));
const token = 'mock-jwt-token-user-doctor-1-1';
const data = { diagnosis: 'Control cardiologic', clinicalNotes: 'Observații private', recommendations: 'Revino la control peste o lună.' };
beforeEach(() => resetMockAppointments());
function renderAgenda(role = 'doctor') {
  localStorage.setItem('medconnect_auth', JSON.stringify({ user: { id: `user-${role}-1`, role }, token }));
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AuthProvider><DoctorSchedulePage /></AuthProvider></MemoryRouter></QueryClientProvider>);
}
async function openNote(status = 'Confirmată') {
  await screen.findByRole('list');
  const card = screen.getAllByRole('listitem').find((item) => within(item).queryByText(status))!;
  await userEvent.setup().click(within(card).getByRole('button', { name: 'Notițe consultație' }));
  await within(card).findByLabelText('Diagnostic');
  return card;
}
function fillNote() {
  fireEvent.change(screen.getByLabelText('Diagnostic'), { target: { value: data.diagnosis } });
  fireEvent.change(screen.getByLabelText('Notițe clinice (doar pentru medic)'), { target: { value: data.clinicalNotes } });
  fireEvent.change(screen.getByLabelText('Recomandări pentru pacient'), { target: { value: data.recommendations } });
}

it('adds and edits notes inside the selected appointment and keeps the team medical record controls', async () => {
  const user = userEvent.setup(); const view = renderAgenda(); const card = await openNote();
  expect(within(card).getByRole('button', { name: 'Dosar medical' })).toBeInTheDocument();
  fillNote(); await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(within(card).getByText('Finalizată')).toBeInTheDocument();
  fireEvent.change(within(card).getByLabelText('Notițe clinice (doar pentru medic)'), { target: { value: 'Notițe editate' } });
  await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  await waitFor(async () => expect((await getConsultationNote('demo-confirmed', token)).clinicalNotes).toBe('Notițe editate'));
  expect((await getConsultationNote('demo-completed', token)).recommendations).not.toBe(data.recommendations);
  view.unmount(); renderAgenda(); await openNote('Finalizată');
  expect(await getConsultationNote('demo-confirmed', token)).toMatchObject({ clinicalNotes: 'Notițe editate' });
});

it('preserves a draft across collapsing the panel and blocks invalid submissions', async () => {
  const post = vi.fn(() => HttpResponse.json({})); server.use(http.post('/api/appointments/:id/notes', post));
  const user = userEvent.setup(); renderAgenda(); const card = await openNote();
  await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  expect(await within(card).findByText('Diagnosticul este obligatoriu')).toBeInTheDocument(); expect(post).not.toHaveBeenCalled();
  fillNote(); await user.click(within(card).getByRole('button', { name: 'Ascunde notițele' }));
  await user.click(within(card).getByRole('button', { name: 'Notițe consultație' }));
  expect(within(card).getByLabelText('Notițe clinice (doar pentru medic)')).toHaveValue(data.clinicalNotes);
});

it('keeps unsaved text after an API failure and permits retry', async () => {
  server.use(http.post('/api/appointments/:id/notes', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  const user = userEvent.setup(); renderAgenda(); const card = await openNote(); fillNote();
  await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  expect(await within(card).findByRole('alert')).toHaveTextContent('Modificările sunt păstrate');
  expect(within(card).getByLabelText('Diagnostic')).toHaveValue(data.diagnosis);
  await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
});

it('offers a retry after failing to read an existing note', async () => {
  server.use(http.get('/api/appointments/:id/notes', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  const user = userEvent.setup(); renderAgenda(); await screen.findByRole('list');
  await user.click(screen.getAllByRole('button', { name: 'Notițe consultație' })[0]);
  await screen.findByText('Notițele nu au putut fi încărcate.');
  expect(screen.queryByLabelText('Diagnostic')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reîncearcă încărcarea' }));
  expect(await screen.findByLabelText('Diagnostic')).toBeInTheDocument();
});

it.each(['patient', 'admin'])('does not render a notes editor for %s', async (role) => {
  const get = vi.fn(() => HttpResponse.json({})); server.use(http.get('/api/appointments/:id/notes', get));
  renderAgenda(role); expect(screen.queryByRole('button', { name: 'Notițe consultație' })).not.toBeInTheDocument(); expect(get).not.toHaveBeenCalled();
});

it('mock validates appointment ownership, status and patient note privacy', async () => {
  await expect(saveConsultationNote('demo-confirmed', data, null)).rejects.toMatchObject({ status: 401 });
  await expect(saveConsultationNote('demo-confirmed', data, 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(saveConsultationNote('app-1', data, token)).rejects.toMatchObject({ status: 403 });
  await expect(saveConsultationNote('demo-pending', data, token)).rejects.toMatchObject({ status: 409 });
  await saveConsultationNote('demo-confirmed', data, token);
  const note = await fetchApi<Record<string, unknown>>('/appointments/demo-confirmed/notes', { headers: { Authorization: 'Bearer mock-jwt-token-user-patient-1-1' } });
  expect(note).toMatchObject({ diagnosis: data.diagnosis, recommendations: data.recommendations }); expect(note).not.toHaveProperty('clinicalNotes');
  const list = await fetchApi<unknown[]>('/appointments/my-patient', { headers: { Authorization: 'Bearer mock-jwt-token-user-patient-1-1' } });
  expect(JSON.stringify(list)).not.toContain(data.clinicalNotes);
});

it('prevents duplicate note saves while the request is pending', async () => {
  let finish = () => {}; const pending = new Promise<void>((resolve) => { finish = resolve; });
  const post = vi.fn(async () => { await pending; return HttpResponse.json({ ...data, id: 'note', appointmentId: 'demo-confirmed' }); });
  server.use(http.post('/api/appointments/:id/notes', post));
  const user = userEvent.setup(); renderAgenda(); await openNote(); fillNote();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText('Diagnostic')).toBeDisabled(); const saving = screen.getByRole('button', { name: 'Se salvează…' });
  expect(saving).toBeDisabled(); await user.click(saving); finish();
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.'); expect(post).toHaveBeenCalledTimes(1);
});
