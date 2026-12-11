import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { transferableAbortController } from 'node:util';
import { server } from '@/mocks/server';
import { resetMockAppointments } from '@/mocks/handlers';
import { fetchApi } from '@/services/api';
import { AuthProvider } from '../auth/context/AuthContext';
import { DoctorSchedulePage } from './DoctorSchedulePage';
import { getConsultationNote, saveConsultationNote } from './doctorAppointmentApi';
import { previewConsultationSummary } from '../ai/aiApi';

vi.mock('@/components/video/VideoCall', () => ({ VideoCall: () => null }));
const token = 'mock-jwt-token-user-doctor-1-1';
const data = { diagnosis: 'Control cardiologic', clinicalNotes: 'Observații private', recommendations: 'Revino la control peste o lună.' };
beforeEach(() => {
  resetMockAppointments();
  // Node's fetch requires its own AbortSignal rather than jsdom's implementation.
  vi.stubGlobal('AbortController', transferableAbortController().constructor);
});
afterEach(() => vi.unstubAllGlobals());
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

const generate = () => screen.getByRole('button', { name: 'Generează rezumat pentru pacient' });
const preview = () => screen.getByLabelText('Previzualizare rezumat pentru pacient');
const summaryResponse = (summary = 'Rezumat generat pentru verificare.', appointmentId = 'demo-confirmed') => ({
  appointmentId, summary, disclaimer: 'Verifică rezumatul înainte de salvare.', persisted: false,
});

it('generates only a draft from public fields, edits it, and saves the reviewed summary with the note', async () => {
  const request = vi.fn();
  server.use(http.post('/api/ai/summarize', async ({ request: req }) => {
    request(await req.json(), req.headers.get('Authorization')); return HttpResponse.json(summaryResponse());
  }));
  const user = userEvent.setup(); renderAgenda(); const card = await openNote(); fillNote();
  await user.click(generate());
  expect(await screen.findByLabelText('Previzualizare rezumat pentru pacient')).toHaveValue('Rezumat generat pentru verificare.');
  expect(request).toHaveBeenCalledWith({ appointmentId: 'demo-confirmed', diagnosis: data.diagnosis, recommendations: data.recommendations }, `Bearer ${token}`);
  expect(screen.getByRole('note')).toHaveTextContent('Verifică rezumatul înainte de salvare.');
  expect(screen.getByRole('status')).toHaveTextContent('Nu este încă salvat.');
  await expect(getConsultationNote('demo-confirmed', token)).rejects.toMatchObject({ status: 404 });
  expect(within(card).getByText('Confirmată')).toBeInTheDocument();
  fireEvent.change(preview(), { target: { value: 'Rezumat revizuit de medic.\nA doua indicație.' } });
  await user.click(within(card).getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(await getConsultationNote('demo-confirmed', token)).toMatchObject({ aiSummary: 'Rezumat revizuit de medic.\nA doua indicație.', clinicalNotes: data.clinicalNotes });
  expect(preview()).toHaveValue('Rezumat revizuit de medic.\nA doua indicație.');
  const patientNote = await fetchApi<Record<string, unknown>>('/appointments/demo-confirmed/notes', { headers: { Authorization: 'Bearer mock-jwt-token-user-patient-1-1' } });
  expect(patientNote.aiSummary).toBe('Rezumat revizuit de medic.\nA doua indicație.'); expect(patientNote).not.toHaveProperty('clinicalNotes');
});

it('validates diagnosis and recommendations before calling the generator', async () => {
  const post = vi.fn(() => HttpResponse.json(summaryResponse())); server.use(http.post('/api/ai/summarize', post));
  renderAgenda(); await openNote(); await userEvent.setup().click(generate());
  expect(await screen.findByText('Diagnosticul este obligatoriu')).toBeInTheDocument();
  expect(screen.getByText('Recomandările către pacient sunt obligatorii')).toBeInTheDocument();
  expect(screen.getByLabelText('Diagnostic')).toHaveAccessibleDescription('Diagnosticul este obligatoriu');
  expect(post).not.toHaveBeenCalled();
});

it('loads a saved summary and retains it when only private clinical notes are edited', async () => {
  await saveConsultationNote('demo-completed', { ...data, aiSummary: 'Rezumat salvat anterior.' }, token);
  const user = userEvent.setup(); renderAgenda(); await openNote('Finalizată');
  expect(preview()).toHaveValue('Rezumat salvat anterior.');
  fireEvent.change(screen.getByLabelText('Notițe clinice (doar pentru medic)'), { target: { value: 'Notițe private actualizate' } });
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect(await getConsultationNote('demo-completed', token)).toMatchObject({ aiSummary: 'Rezumat salvat anterior.', clinicalNotes: 'Notițe private actualizate' });
});

it('keeps the existing edited preview and draft after failed regeneration and permits retry', async () => {
  await saveConsultationNote('demo-completed', { ...data, aiSummary: 'Rezumat salvat.' }, token);
  server.use(http.post('/api/ai/summarize', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  const user = userEvent.setup(); renderAgenda(); await openNote('Finalizată');
  fireEvent.change(preview(), { target: { value: 'Modificare manuală nesalvată.' } });
  await user.click(generate()); expect(await screen.findByRole('alert')).toHaveTextContent('previzualizarea existentă sunt păstrate');
  expect(preview()).toHaveValue('Modificare manuală nesalvată.'); expect(screen.getByLabelText('Diagnostic')).toHaveValue(data.diagnosis);
  await user.click(generate()); await screen.findByText('Rezumat generat pentru previzualizare. Nu este încă salvat.');
  expect((preview() as HTMLTextAreaElement).value).toContain(data.recommendations);
  expect((await getConsultationNote('demo-completed', token)).aiSummary).toBe('Rezumat salvat.');
});

it.each(['Diagnostic', 'Recomandări pentru pacient'])('removes an outdated summary when %s changes, without saving it automatically', async (field) => {
  await saveConsultationNote('demo-completed', { ...data, aiSummary: 'Rezumat vechi.' }, token);
  const user = userEvent.setup(); renderAgenda(); await openNote('Finalizată');
  fireEvent.change(screen.getByLabelText(field), { target: { value: 'Text actualizat pentru consultație.' } });
  expect(screen.queryByLabelText('Previzualizare rezumat pentru pacient')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Rezumatul anterior a fost eliminat din salvare');
  expect((await getConsultationNote('demo-completed', token)).aiSummary).toBe('Rezumat vechi.');
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' })); await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect((await getConsultationNote('demo-completed', token)).aiSummary).toBeNull();
});

it.each(['remove', 'clear'])('can %s the optional summary and save without it', async (action) => {
  await saveConsultationNote('demo-completed', { ...data, aiSummary: 'Rezumat salvat.' }, token);
  const user = userEvent.setup(); renderAgenda(); await openNote('Finalizată');
  if (action === 'remove') await user.click(screen.getByRole('button', { name: 'Elimină rezumatul' }));
  else fireEvent.change(preview(), { target: { value: '   ' } });
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' })); await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect((await getConsultationNote('demo-completed', token)).aiSummary).toBeNull();
});

it('blocks duplicate generations and saving until the preview response arrives', async () => {
  let finish = () => {}; const pending = new Promise<void>((resolve) => { finish = resolve; });
  const post = vi.fn(async () => { await pending; return HttpResponse.json(summaryResponse()); });
  const save = vi.fn(() => HttpResponse.json({}));
  server.use(http.post('/api/ai/summarize', post), http.post('/api/appointments/:id/notes', save));
  const user = userEvent.setup(); renderAgenda(); await openNote(); fillNote(); await user.click(generate());
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText('Diagnostic')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Salvează notițele' })).toBeDisabled();
  const busy = screen.getByRole('button', { name: 'Se generează rezumatul…' }); expect(busy).toBeDisabled(); await user.click(busy);
  fireEvent.submit(screen.getByLabelText('Diagnostic').closest('form')!); expect(save).not.toHaveBeenCalled();
  finish(); await screen.findByLabelText('Previzualizare rezumat pentru pacient');
  expect(post).toHaveBeenCalledTimes(1); expect(save).not.toHaveBeenCalled();
});

it('discards a late response if the source draft changed', async () => {
  let finish = () => {}; const pending = new Promise<void>((resolve) => { finish = resolve; });
  server.use(http.post('/api/ai/summarize', async () => { await pending; return HttpResponse.json(summaryResponse()); }));
  renderAgenda(); await openNote(); fillNote(); await userEvent.setup().click(generate());
  await waitFor(() => expect(screen.getByLabelText('Diagnostic')).toBeDisabled());
  // Simulate an external form update even though direct user input is disabled.
  fireEvent.change(screen.getByLabelText('Diagnostic'), { target: { value: 'Diagnostic modificat' } }); finish();
  await screen.findByText('Datele consultației s-au schimbat. Generează din nou rezumatul.');
  expect(screen.queryByLabelText('Previzualizare rezumat pentru pacient')).not.toBeInTheDocument();
});

it.each([
  { ...summaryResponse(), summary: ' ' },
  { ...summaryResponse(), appointmentId: 'another-appointment' },
  { ...summaryResponse(), persisted: true },
])('rejects unusable preview responses without changing the note: %j', async (body) => {
  server.use(http.post('/api/ai/summarize', () => HttpResponse.json(body)));
  renderAgenda(); await openNote(); fillNote(); await userEvent.setup().click(generate());
  expect(await screen.findByRole('alert')).toHaveTextContent('Rezumatul nu a putut fi generat.');
  expect(screen.getByLabelText('Diagnostic')).toHaveValue(data.diagnosis);
  expect(screen.queryByLabelText('Previzualizare rezumat pentru pacient')).not.toBeInTheDocument();
});

it('allows shortening an oversized generated summary before saving', async () => {
  server.use(http.post('/api/ai/summarize', () => HttpResponse.json(summaryResponse('a'.repeat(2001)))));
  const user = userEvent.setup(); renderAgenda(); await openNote(); fillNote(); await user.click(generate());
  await screen.findByLabelText('Previzualizare rezumat pentru pacient');
  expect(await screen.findByText('Rezumatul poate avea cel mult 2000 de caractere')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' }));
  await expect(getConsultationNote('demo-confirmed', token)).rejects.toMatchObject({ status: 404 });
  fireEvent.change(preview(), { target: { value: 'Rezumat scurt verificat.' } });
  await user.click(screen.getByRole('button', { name: 'Salvează notițele' })); await screen.findByText('Notițele consultației pentru Sarah Connor au fost salvate.');
  expect((await getConsultationNote('demo-confirmed', token)).aiSummary).toBe('Rezumat scurt verificat.');
});

it('the summary mock enforces draft ownership and does not persist previews', async () => {
  await expect(previewConsultationSummary('demo-confirmed', data, null)).rejects.toMatchObject({ status: 401 });
  await expect(previewConsultationSummary('demo-confirmed', data, 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(previewConsultationSummary('app-1', data, token)).rejects.toMatchObject({ status: 403 });
  await expect(previewConsultationSummary('demo-pending', data, token)).rejects.toMatchObject({ status: 409 });
  const result = await previewConsultationSummary('demo-confirmed', data, token); expect(result.persisted).toBe(false); expect(result.summary).not.toContain(data.clinicalNotes);
  await expect(getConsultationNote('demo-confirmed', token)).rejects.toMatchObject({ status: 404 });
});
