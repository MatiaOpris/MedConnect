import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

function renderAgenda() {
  localStorage.setItem('medconnect_auth', JSON.stringify({ user: { id: 'user-doctor-1', role: 'doctor' }, token }));
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AuthProvider><DoctorSchedulePage /></AuthProvider></MemoryRouter></QueryClientProvider>);
}

async function openNote(status = 'CONFIRMED') {
  await screen.findByRole('list');
  const card = screen.getAllByRole('listitem').find((item) => within(item).queryByText(status === 'CONFIRMED' ? 'Confirmată' : 'Finalizată'))!;
  await userEvent.setup().click(within(card).getByRole('button', { name: 'Notițe consultație' }));
  await within(card).findByLabelText('Diagnostic');
  return card;
}

function fillNote() {
  fireEvent.change(screen.getByLabelText('Diagnostic'), { target: { value: data.diagnosis } });
  fireEvent.change(screen.getByLabelText('Notițe clinice (doar pentru medic)'), { target: { value: data.clinicalNotes } });
  fireEvent.change(screen.getByLabelText('Recomandări pentru pacient'), { target: { value: data.recommendations } });
}

it('adds and edits notes inside the selected appointment and marks it completed', async () => {
  const user = userEvent.setup();
  const view = renderAgenda();
  const card = await openNote();
  expect(within(card).getByLabelText('Diagnostic')).toHaveValue('');
  fillNote();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(within(card).getByText('Finalizată')).toBeInTheDocument();
  expect(await getConsultationNote('demo-confirmed', token)).toMatchObject(data);
  view.unmount();
  renderAgenda();
  await screen.findByRole('list');
  const cards = screen.getAllByRole('listitem');
  const savedCard = cards.find((item) => within(item).queryByText(/Online/)&& within(item).queryByText('Finalizată'))!;
  await user.click(within(savedCard).getByRole('button', { name: 'Notițe consultație' }));
  expect(await screen.findByLabelText('Diagnostic')).toHaveValue(data.diagnosis);
  fireEvent.change(screen.getByLabelText('Diagnostic'), { target: { value: 'Diagnostic actualizat' } });
  expect(screen.queryByText('Notițele consultației pentru Sarah Connor au fost salvate.')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(await getConsultationNote('demo-confirmed', token)).toMatchObject({ diagnosis: 'Diagnostic actualizat' });
});

it('keeps notes isolated between appointments and preserves drafts when collapsed', async () => {
  const user = userEvent.setup();
  renderAgenda();
  const first = await openNote();
  fillNote();
  await user.click(within(first).getByRole('button', { name: 'Ascunde notițele' }));
  const other = await openNote('COMPLETED');
  expect(within(other).getByLabelText('Diagnostic')).toHaveValue('Control de rutină');
  expect(within(other).getByLabelText('Notițe clinice (doar pentru medic)')).toHaveValue('');
  await user.click(within(first).getByRole('button', { name: 'Notițe consultație' }));
  expect(within(first).getByLabelText('Diagnostic')).toHaveValue(data.diagnosis);
});

it('validates required fields without sending invalid notes', async () => {
  const post = vi.fn(() => HttpResponse.json({}));
  server.use(http.post('/api/appointments/:id/notes', post));
  renderAgenda();
  await openNote();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await waitFor(() => expect(screen.getByLabelText('Diagnostic')).toHaveAccessibleDescription('Diagnosticul este obligatoriu'));
  expect(screen.getByLabelText('Recomandări pentru pacient')).toHaveAttribute('aria-invalid', 'true');
  expect(post).not.toHaveBeenCalled();
});

it('retains edits on save failure and permits retry', async () => {
  server.use(http.post('/api/appointments/demo-confirmed/notes', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  renderAgenda();
  await openNote();
  fillNote();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Modificările sunt păstrate');
  expect(screen.getByLabelText('Notițe clinice (doar pentru medic)')).toHaveValue(data.clinicalNotes);
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
});

it('blocks editing after a failed load and offers retry', async () => {
  server.use(http.get('/api/appointments/demo-confirmed/notes', () => HttpResponse.json({}, { status: 500 }), { once: true }));
  renderAgenda();
  await screen.findByRole('list');
  const card = screen.getAllByRole('listitem').find((item) => within(item).queryByText('Confirmată'))!;
  const user = userEvent.setup();
  await user.click(within(card).getByRole('button', { name: 'Notițe consultație' }));
  await screen.findByText('Notițele nu au putut fi încărcate.');
  expect(screen.queryByRole('button', { name: 'Salvează notițele' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reîncearcă încărcarea' }));
  await screen.findByLabelText('Diagnostic');
});

it('hides the editor for future or inactive appointments', async () => {
  server.use(http.get('/api/appointments/my-doctor', () => HttpResponse.json([
    { id: 'future', status: 'CONFIRMED', startTime: '2099-01-01T10:00:00Z' },
    { id: 'pending', status: 'PENDING', startTime: '2020-01-01T10:00:00Z' },
    { id: 'cancelled', status: 'CANCELLED', startTime: '2020-01-01T10:00:00Z' },
  ].map((item) => ({ ...item, endTime: '2099-01-01T11:00:00Z', type: 'IN_PERSON', patient: { firstName: 'Ana', lastName: 'Pop' }, specialty: { name: 'Cardiologie' } })))));
  renderAgenda();
  await screen.findByRole('list');
  expect(screen.queryByRole('button', { name: 'Notițe consultație' })).not.toBeInTheDocument();
});

it('mock enforces ownership and keeps private notes out of patient responses', async () => {
  await expect(saveConsultationNote('demo-confirmed', data, null)).rejects.toMatchObject({ status: 401 });
  await expect(saveConsultationNote('demo-confirmed', data, 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(saveConsultationNote('app-1', data, token)).rejects.toMatchObject({ status: 403 });
  await expect(saveConsultationNote('demo-pending', data, token)).rejects.toMatchObject({ status: 409 });
  await saveConsultationNote('demo-confirmed', data, token);
  const notes = await fetchApi<Record<string, unknown>>('/appointments/demo-confirmed/notes', { headers: { Authorization: 'Bearer mock-jwt-token-user-patient-1-1' } });
  expect(notes).not.toHaveProperty('clinicalNotes');
  expect(notes).toMatchObject({ diagnosis: data.diagnosis, recommendations: data.recommendations });
  const list = await fetchApi<unknown[]>('/appointments/my-patient', { headers: { Authorization: 'Bearer mock-jwt-token-user-patient-1-1' } });
  expect(JSON.stringify(list)).not.toContain(data.clinicalNotes);
});

it('disables fields and duplicate submissions during saving', async () => {
  let finish: () => void = () => {};
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const post = vi.fn(async () => { await pending; return HttpResponse.json({ ...data, id: 'note', appointmentId: 'demo-confirmed' }); });
  server.use(http.post('/api/appointments/demo-confirmed/notes', post));
  renderAgenda();
  await openNote();
  fillNote();
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText('Diagnostic')).toBeDisabled();
  const saving = screen.getByRole('button', { name: 'Se salvează…' });
  expect(saving).toBeDisabled();
  await user.click(saving);
  finish();
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(post).toHaveBeenCalledTimes(1);
});
