import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { resetMockAdminDoctors } from '@/mocks/handlers';
import { Header } from '@/components/common/Header';
import { AuthProvider } from '../auth/context/AuthContext';
import { RequireAdmin } from './RequireAdmin';
import { AdminDoctorsPage } from './AdminDoctorsPage';
import { adminApi } from './adminApi';

const token = 'mock-jwt-token-user-admin-1-1';
beforeEach(() => resetMockAdminDoctors());
function renderPage(role: string | null = 'admin', path = '/admin') {
  if (role) localStorage.setItem('medconnect_auth', JSON.stringify({ user: { id: `user-${role}-1`, role }, token }));
  return render(<QueryClientProvider client={new QueryClient()}><AuthProvider><MemoryRouter initialEntries={[path]}><Header /><Routes>
    <Route path="/login" element={<h1>Autentificare necesară</h1>} /><Route path="/dashboard" element={<h1>Dashboard</h1>} /><Route path="/" element={<h1>Acasă</h1>} />
    <Route element={<RequireAdmin />}><Route path="/admin/*" element={<AdminDoctorsPage />} /></Route>
  </Routes></MemoryRouter></AuthProvider></QueryClientProvider>);
}
it.each([null, 'patient', 'doctor'])('redirects %s from nested admin routes and hides admin navigation', async (role) => {
  const get = vi.fn(() => HttpResponse.json([])); server.use(http.get('/api/admin/pending-doctors', get)); renderPage(role, '/admin/users');
  await screen.findByRole('heading', { name: role ? 'Dashboard' : 'Autentificare necesară' });
  expect(screen.queryByRole('link', { name: 'Panou Admin' })).not.toBeInTheDocument(); expect(get).not.toHaveBeenCalled();
});
it('restores an admin session and can approve, suspend and reactivate a doctor', async () => {
  renderPage(); const user = userEvent.setup(); const card = (await screen.findByRole('heading', { name: 'Dr. Radu Vasilescu' })).closest('li')!;
  expect(screen.getByRole('link', { name: 'Panou Admin' })).toHaveAttribute('href', '/admin');
  expect(screen.getByRole('heading', { name: 'Dr. Andrei Popescu' })).toBeInTheDocument();
  await user.click(within(card).getByRole('button', { name: 'Aprobă Medic' })); await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
  expect(within(card).getByText('Aprobat')).toBeInTheDocument();
  await user.click(within(card).getByRole('button', { name: 'Suspendă' })); await screen.findByText('Medicul a fost suspendat.');
  expect(within(card).getByText('Suspendat')).toBeInTheDocument();
  expect((await adminApi.doctors(token)).some(({ id }) => id === 'doc-pending-1')).toBe(false);
  await user.click(within(card).getByRole('button', { name: 'Aprobă Medic' })); await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
  expect(within(card).getByText('Aprobat')).toBeInTheDocument();
});
it('can suspend a doctor who was already approved before opening the panel', async () => {
  renderPage(); const card = (await screen.findByRole('heading', { name: 'Dr. Andrei Popescu' })).closest('li')!;
  await userEvent.setup().click(within(card).getByRole('button', { name: 'Suspendă' }));
  await screen.findByText('Medicul a fost suspendat.'); expect(within(card).getByText('Suspendat')).toBeInTheDocument();
});
it('keeps the original state after a failed save and permits retry', async () => {
  server.use(http.patch('/api/admin/doctors/:id/status', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  renderPage(); const user = userEvent.setup(); const button = await screen.findByRole('button', { name: 'Aprobă Medic' }); await user.click(button);
  await screen.findByText('Starea nu a putut fi actualizată. Încearcă din nou.'); expect(screen.getByText('În așteptare')).toBeInTheDocument();
  await user.click(button); await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
});
it('retries list errors and redirects when a cached role is denied by the API', async () => {
  server.use(http.get('/api/admin/pending-doctors', () => HttpResponse.json({}, { status: 503 }), { once: true }));
  const view = renderPage(); await screen.findByText('Lista medicilor nu a putut fi încărcată.');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Reîncearcă' })); await screen.findByRole('heading', { name: 'Dr. Radu Vasilescu' });
  view.unmount(); server.use(http.get('/api/admin/pending-doctors', () => HttpResponse.json({}, { status: 403 }))); renderPage();
  await screen.findByRole('heading', { name: 'Acasă' });
});
it('locks all actions during an update and prevents duplicate requests', async () => {
  let finish = () => {}; const pending = new Promise<void>((resolve) => { finish = resolve; });
  const update = vi.fn(async () => { await pending; return HttpResponse.json({ id: 'doc-pending-1', approvalStatus: 'APPROVED' }); });
  server.use(http.patch('/api/admin/doctors/:id/status', update)); renderPage(); const user = userEvent.setup();
  const button = await screen.findByRole('button', { name: 'Aprobă Medic' }); await user.click(button); await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(button).toBeDisabled(); await user.click(button); finish(); await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.'); expect(update).toHaveBeenCalledTimes(1);
});
it('loads every approved-doctor page without dropping the pending list', async () => {
  const search = vi.fn(({ request }: { request: Request }) => HttpResponse.json({
    data: [{ id: `approved-${new URL(request.url).searchParams.get('page')}`, user: { firstName: 'Medic', lastName: 'Test' }, clinicName: 'Clinică', city: 'Cluj' }], meta: { totalPages: 2 },
  }));
  server.use(http.get('/api/doctors/search', search));
  const list = await adminApi.doctors(token); expect(list.map(({ id }) => id)).toEqual(expect.arrayContaining(['approved-1', 'approved-2', 'doc-pending-1'])); expect(search).toHaveBeenCalledTimes(2);
});
it('mock enforces authorization and validates status updates', async () => {
  await expect(adminApi.doctors(null)).rejects.toMatchObject({ status: 401 });
  await expect(adminApi.update('doc-1', 'SUSPENDED', 'mock-jwt-token-user-doctor-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(adminApi.update('missing', 'APPROVED', token)).rejects.toMatchObject({ status: 404 });
});
