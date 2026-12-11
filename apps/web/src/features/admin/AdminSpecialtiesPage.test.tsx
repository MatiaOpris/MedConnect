import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { fetchApi } from '@/services/api';
import { AuthProvider } from '../auth/context/AuthContext';
import { RequireAdmin } from './RequireAdmin';
import { AdminSpecialtiesPage } from './AdminSpecialtiesPage';
import { AdminDoctorsPage } from './AdminDoctorsPage';
import { specialtiesApi } from './specialtiesApi';

const token = 'mock-jwt-token-user-admin-1-1';

function renderPage(role: string | null = 'admin', path = '/admin/specialties') {
  if (role) localStorage.setItem('medconnect_auth', JSON.stringify({
    user: { id: `user-${role}-1`, email: `${role}@medconnect.org`, role },
    token: `mock-jwt-token-user-${role}-1-1`,
  }));
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider><MemoryRouter initialEntries={[path]}><Routes>
        <Route path="/login" element={<h1>Autentificare necesară</h1>} />
        <Route path="/dashboard" element={<h1>Dashboard</h1>} />
        <Route path="/" element={<h1>Acasă</h1>} />
        <Route element={<RequireAdmin />}>
          <Route path="/admin" element={<AdminDoctorsPage />} />
          <Route path="/admin/specialties" element={<AdminSpecialtiesPage />} />
        </Route>
      </Routes></MemoryRouter></AuthProvider>
    </QueryClientProvider>,
  );
}

describe('Admin specialty management', () => {
  it('opens specialty management from the existing admin panel', async () => {
    renderPage('admin', '/admin');
    const tools = await screen.findByRole('region', { name: 'Instrumente și gestiune' });
    await userEvent.setup().click(within(tools).getByRole('link', { name: /Gestionare specialități/ }));
    expect(await screen.findByRole('heading', { name: 'Gestionare specialități' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Cardiologie' })).toBeInTheDocument();
  });

  it('creates, edits and reloads a specialty, including clearing its description', async () => {
    const user = userEvent.setup();
    const view = renderPage();
    const name = await screen.findByLabelText('Nume specialitate');
    await user.type(name, '  Urologie  ');
    await user.type(screen.getByLabelText('Descriere (opțional)'), 'Consultații urologice.');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByText('Specialitatea a fost adăugată.')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('heading', { name: 'Urologie' })).toBeInTheDocument();
    expect(name).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Editează Urologie' }));
    expect(screen.getByLabelText('Nume specialitate')).toHaveValue('Urologie');
    await user.clear(screen.getByLabelText('Nume specialitate'));
    await user.type(screen.getByLabelText('Nume specialitate'), 'Urologie pediatrică');
    await user.clear(screen.getByLabelText('Descriere (opțional)'));
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }));
    expect(await screen.findByText('Specialitatea a fost actualizată.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Urologie pediatrică' })).toBeInTheDocument();
    view.unmount();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Editează Urologie pediatrică' }));
    expect(screen.getByLabelText('Descriere (opțional)')).toHaveValue('');
  });

  it('rejects duplicate names regardless of case and surrounding spaces, before sending a request', async () => {
    const create = vi.fn(() => HttpResponse.json({}));
    const update = vi.fn(() => HttpResponse.json({}));
    server.use(http.post('/api/specialties', create), http.patch('/api/specialties/:id', update));
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Nume specialitate'), '  cARDIOLOGIE  ');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByText('Există deja o specialitate cu acest nume.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nume specialitate')).toHaveAccessibleDescription('Există deja o specialitate cu acest nume.');
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Editează Cardiologie' }));
    expect(screen.queryByRole('button', { name: 'Specialitate nouă' })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Nume specialitate'));
    await user.type(screen.getByLabelText('Nume specialitate'), 'DERMATOLOGIE');
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }));
    expect(await screen.findByText('Există deja o specialitate cu acest nume.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('allows editing a description while retaining the same specialty name', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Editează Cardiologie' }));
    await user.clear(screen.getByLabelText('Descriere (opțional)'));
    await user.type(screen.getByLabelText('Descriere (opțional)'), 'Descriere actualizată.');
    await user.click(screen.getByRole('button', { name: 'Salvează modificările' }));
    expect(await screen.findByText('Specialitatea a fost actualizată.')).toBeInTheDocument();
    expect(screen.getByText('Descriere actualizată.')).toBeInTheDocument();
  });

  it('validates a blank name and lets the admin cancel editing without saving', async () => {
    const create = vi.fn(() => HttpResponse.json({}));
    server.use(http.post('/api/specialties', create));
    const user = userEvent.setup();
    renderPage();
    await screen.findByLabelText('Nume specialitate');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByText('The name must have at least 2 characters')).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Editează Cardiologie' }));
    await user.clear(screen.getByLabelText('Nume specialitate'));
    await user.type(screen.getByLabelText('Nume specialitate'), 'Nume nesalvat');
    await user.click(screen.getByRole('button', { name: 'Anulează' }));
    expect(screen.getByRole('heading', { name: 'Cardiologie' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nume specialitate')).toHaveValue('');
    expect(screen.queryByRole('heading', { name: 'Nume nesalvat' })).not.toBeInTheDocument();
  });

  it('displays a server conflict from another admin and preserves the entered name', async () => {
    server.use(http.post('/api/specialties', () => HttpResponse.json({ message: 'Already exists.' }, { status: 409 })));
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Nume specialitate'), 'Urologie');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByText('Există deja o specialitate cu acest nume.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nume specialitate')).toHaveValue('Urologie');
    expect(screen.queryByText('Specialitatea a fost adăugată.')).not.toBeInTheDocument();
  });

  it('retains the input after a failed save and permits retry', async () => {
    server.use(http.post('/api/specialties', () => HttpResponse.json({ message: 'Încearcă mai târziu.' }, { status: 503 }), { once: true }));
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Nume specialitate'), 'Urologie');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Încearcă mai târziu.');
    expect(screen.getByLabelText('Nume specialitate')).toHaveValue('Urologie');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByText('Specialitatea a fost adăugată.')).toBeInTheDocument();
  });

  it('retries a failed catalog request and supports an empty list', async () => {
    server.use(
      http.get('/api/specialties', () => new HttpResponse(null, { status: 500 }), { once: true }),
      http.get('/api/specialties', () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('Lista specialităților nu a putut fi încărcată.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nume specialitate')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reîncearcă' }));
    expect(await screen.findByText('Nu există specialități. Adaugă prima specialitate.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adaugă specialitatea' })).toBeEnabled();
  });

  it('locks editing and prevents duplicate requests during a save', async () => {
    let finish = () => {};
    const pending = new Promise<void>((resolve) => { finish = resolve; });
    const update = vi.fn(async () => {
      await pending;
      return HttpResponse.json({ id: 'spec-1', name: 'Cardiologie', description: 'Descriere salvată.' });
    });
    server.use(http.patch('/api/specialties/:id', update));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Editează Cardiologie' }));
    const save = screen.getByRole('button', { name: 'Salvează modificările' });
    await user.click(save);
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(save).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anulează' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Editează Dermatologie' })).toBeDisabled();
    await user.click(save);
    finish();
    expect(await screen.findByText('Specialitatea a fost actualizată.')).toBeInTheDocument();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it.each([null, 'patient', 'doctor'])('blocks %s accounts before loading the admin page', async (role) => {
    const list = vi.fn(() => HttpResponse.json([]));
    server.use(http.get('/api/specialties', list));
    renderPage(role);
    expect(await screen.findByRole('heading', { name: role ? 'Dashboard' : 'Autentificare necesară' })).toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
  });

  it.each([[401, 'Autentificare necesară'], [403, 'Acasă']] as const)('handles API denial %s even with a restored admin session', async (status, heading) => {
    server.use(http.post('/api/specialties', () => new HttpResponse(null, { status })));
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByLabelText('Nume specialitate'), 'Urologie');
    await user.click(screen.getByRole('button', { name: 'Adaugă specialitatea' }));
    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('enforces duplicate names and permissions in the mock API and updates patient-facing specialty names', async () => {
    await expect(specialtiesApi.save({ name: 'Urologie' }, undefined, null)).rejects.toMatchObject({ status: 401 });
    await expect(specialtiesApi.save({ name: 'Urologie' }, undefined, 'mock-jwt-token-user-patient-1-1')).rejects.toMatchObject({ status: 403 });
    await expect(specialtiesApi.save({ name: '  cARDIOLOGIE ' }, undefined, token)).rejects.toMatchObject({ status: 409 });
    await expect(specialtiesApi.save({ name: 'Urologie' }, 'missing', token)).rejects.toMatchObject({ status: 404 });
    await specialtiesApi.save({ name: 'Cardiologie clinică' }, 'spec-1', token);
    const doctor = await fetchApi<{ specialties: { specialty: { name: string } }[] }>('/doctors/doc-1');
    expect(doctor.specialties[0].specialty.name).toBe('Cardiologie clinică');
  });
});
