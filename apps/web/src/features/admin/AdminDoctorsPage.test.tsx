import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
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
  if (role) localStorage.setItem('medconnect_auth', JSON.stringify({ user: { id: `user-${role}-1`, role }, token: `mock-jwt-token-user-${role}-1-1` }));
  return render(<QueryClientProvider client={new QueryClient()}><AuthProvider><MemoryRouter initialEntries={[path]}>
    <Header /><Routes>
      <Route path="/login" element={<h1>Pagina de autentificare</h1>} />
      <Route path="/dashboard" element={<h1>Panoul utilizatorului</h1>} />
      <Route path="/" element={<h1>Acasă</h1>} />
      <Route element={<RequireAdmin />}><Route path="/admin/*" element={<AdminDoctorsPage />} /></Route>
    </Routes>
  </MemoryRouter></AuthProvider></QueryClientProvider>);
}

it.each([null, 'patient', 'doctor'])('redirects %s and hides admin navigation without fetching admin data', async (role) => {
  const get = vi.fn(() => HttpResponse.json([]));
  server.use(http.get('/api/admin/doctors', get));
  renderPage(role, '/admin/users');
  await screen.findByRole('heading', { name: role ? 'Panoul utilizatorului' : 'Pagina de autentificare' });
  expect(screen.queryByRole('link', { name: 'Panou Admin' })).not.toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});

it('restores an admin session on direct navigation and approves, suspends, and reapproves doctors', async () => {
  const user = userEvent.setup();
  renderPage();
  await screen.findByRole('heading', { name: 'Dr. Radu Vasilescu' });
  expect(screen.getByRole('link', { name: 'Panou Admin' })).toHaveAttribute('href', '/admin');
  const card = screen.getByRole('heading', { name: 'Dr. Radu Vasilescu' }).closest('li')!;
  expect(within(card).getByText('În așteptare')).toBeInTheDocument();
  await user.click(within(card).getByRole('button', { name: 'Aprobă Medic' }));
  await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
  expect(within(card).getByText('Aprobat')).toBeInTheDocument();
  await user.click(within(card).getByRole('button', { name: 'Suspendă' }));
  await screen.findByText('Medicul a fost suspendat.');
  expect(within(card).getByText('Suspendat')).toBeInTheDocument();
  await user.click(within(card).getByRole('button', { name: 'Aprobă Medic' }));
  await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
  expect(within(card).getByText('Aprobat')).toBeInTheDocument();
});

it('keeps state unchanged when saving fails and permits retry', async () => {
  server.use(http.patch('/api/admin/doctors/doc-pending-1/status', () => HttpResponse.json({}, { status: 500 }), { once: true }));
  renderPage();
  const user = userEvent.setup();
  const button = await screen.findByRole('button', { name: 'Aprobă Medic' });
  await user.click(button);
  await screen.findByText('Starea nu a putut fi actualizată. Încearcă din nou.');
  expect(button).toBeEnabled();
  expect(screen.getByText('În așteptare')).toBeInTheDocument();
  await user.click(button);
  await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
});

it('shows load failure and retries', async () => {
  server.use(http.get('/api/admin/doctors', () => HttpResponse.json({}, { status: 500 }), { once: true }));
  renderPage();
  await screen.findByText('Lista medicilor nu a putut fi încărcată.');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Reîncearcă' }));
  await screen.findByRole('heading', { name: 'Dr. Radu Vasilescu' });
});

it('redirects when the API denies access despite a cached admin role', async () => {
  server.use(http.get('/api/admin/doctors', () => HttpResponse.json({}, { status: 403 })));
  renderPage();
  await screen.findByRole('heading', { name: 'Acasă' });
  expect(screen.queryByRole('heading', { name: 'Dr. Radu Vasilescu' })).not.toBeInTheDocument();
});

it('prevents duplicate requests during an update', async () => {
  let finish: () => void = () => {};
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const update = vi.fn(async () => { await pending; return HttpResponse.json({ id: 'doc-pending-1', approvalStatus: 'APPROVED' }); });
  server.use(http.patch('/api/admin/doctors/doc-pending-1/status', update));
  renderPage();
  const user = userEvent.setup();
  const button = await screen.findByRole('button', { name: 'Aprobă Medic' });
  await user.click(button);
  await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
  expect(button).toBeDisabled();
  await user.click(button);
  finish();
  await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.');
  expect(update).toHaveBeenCalledTimes(1);
});

it('the mock enforces admin access and rejects unsupported statuses', async () => {
  await expect(adminApi.doctors(null)).rejects.toMatchObject({ status: 401 });
  await expect(adminApi.doctors('mock-jwt-token-user-doctor-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(adminApi.update('doc-pending-1', 'APPROVED', 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
  await expect(adminApi.update('missing', 'APPROVED', token)).rejects.toMatchObject({ status: 404 });
  expect((await adminApi.doctors(token)).some((doctor) => doctor.approvalStatus === 'APPROVED')).toBe(true);
});
