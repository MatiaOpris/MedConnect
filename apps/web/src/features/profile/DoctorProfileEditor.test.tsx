import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '@/mocks/server';
import { authApi } from '../auth/api/authApi';
import { AuthProvider } from '../auth/context/AuthContext';
import { ProfilePage } from './ProfilePage';
import { profileApi } from './profileApi';
import { doctorAccountApi } from './doctorAccountApi';

function renderProfile() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthProvider><MemoryRouter><ProfilePage /></MemoryRouter></AuthProvider>
    </QueryClientProvider>,
  );
}

async function signIn(role = 'doctor') {
  const session = await authApi.login({ email: `${role}@medconnect.org`, password: 'ValidPassword123' });
  localStorage.setItem('medconnect_auth', JSON.stringify(session));
  return session;
}

async function replace(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  const input = screen.getByLabelText(label);
  await user.clear(input);
  await user.type(input, value);
}

const saveButton = () => screen.getByRole('button', { name: 'Salvează modificările' });
const successMessage = 'Toate modificările profilului au fost salvate.';

describe('Unified doctor profile', () => {
  afterEach(() => vi.restoreAllMocks());

  it('saves contact, professional details, specialty replacements and both consultation prices with one button', async () => {
    const session = await signIn();
    const user = userEvent.setup();
    const view = renderProfile();
    await screen.findByLabelText('Prenume');
    expect(screen.getAllByRole('form')).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'My profile' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Adresă email')).toHaveAttribute('readonly');
    expect(screen.getAllByRole('button', { name: /Salvează/ })).toHaveLength(1);
    await replace(user, 'Prenume', 'Ana');
    await replace(user, 'Nume', 'Pop');
    await user.type(screen.getByLabelText('Telefon'), '+40722123456');
    await replace(user, 'Clinică / cabinet', 'Clinica Nouă');
    await replace(user, 'Oraș', 'Brașov');
    await replace(user, 'Ani de experiență', '15');
    await replace(user, 'Despre medic', 'Consultații de cardiologie.');
    await user.click(await screen.findByRole('checkbox', { name: 'Dermatologie' }));
    await user.click(screen.getByRole('checkbox', { name: 'Cardiologie' }));
    await replace(user, 'Tarif online (lei)', '155.75');
    await replace(user, 'Durată online (minute)', '25');
    await replace(user, 'Tarif la cabinet (lei)', '250.50');
    const beforeSave = await doctorAccountApi.get(session.token ?? null);
    expect(beforeSave.clinicName).not.toBe('Clinica Nouă');
    expect(beforeSave.specialties.map(({ specialty }) => specialty.id)).toEqual(['spec-1']);
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toHaveAttribute('role', 'status');
    expect(JSON.parse(localStorage.getItem('medconnect_auth')!).user.name).toBe('Ana Pop');
    view.unmount();
    renderProfile();
    expect(await screen.findByLabelText('Prenume')).toHaveValue('Ana');
    expect(screen.getByLabelText('Nume')).toHaveValue('Pop');
    expect(screen.getByLabelText('Telefon')).toHaveValue('+40722123456');
    expect(screen.getByLabelText('Clinică / cabinet')).toHaveValue('Clinica Nouă');
    expect(screen.getByLabelText('Oraș')).toHaveValue('Brașov');
    expect(screen.getByLabelText('Ani de experiență')).toHaveValue(15);
    expect(screen.getByLabelText('Despre medic')).toHaveValue('Consultații de cardiologie.');
    expect(await screen.findByRole('checkbox', { name: 'Dermatologie' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Cardiologie' })).not.toBeChecked();
    expect(screen.getByLabelText('Tarif online (lei)')).toHaveValue(155.75);
    expect(screen.getByLabelText('Durată online (minute)')).toHaveValue(25);
    expect(screen.getByLabelText('Tarif la cabinet (lei)')).toHaveValue(250.5);
  });

  it('validates the entire form before sending any changes', async () => {
    const contact = vi.spyOn(profileApi, 'update');
    const professional = vi.spyOn(doctorAccountApi, 'update');
    const specialty = vi.spyOn(doctorAccountApi, 'changeSpecialty');
    const consultation = vi.spyOn(doctorAccountApi, 'saveConsultation');
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    const firstName = await screen.findByLabelText('Prenume');
    await user.clear(firstName);
    await user.type(screen.getByLabelText('Telefon'), 'invalid');
    await user.clear(screen.getByLabelText('Clinică / cabinet'));
    await replace(user, 'Ani de experiență', '-1');
    await user.click(screen.getByRole('checkbox', { name: 'Cardiologie' }));
    await replace(user, 'Tarif online (lei)', '-1');
    await replace(user, 'Durată online (minute)', '0');
    await user.click(saveButton());
    expect(await screen.findByText('Selectează cel puțin o specialitate.')).toBeInTheDocument();
    expect(firstName).toHaveAccessibleDescription('Enter at least 2 characters.');
    expect(screen.getByLabelText('Telefon')).toHaveAccessibleDescription('Enter a valid phone number with 7 to 15 digits.');
    expect(screen.getByLabelText('Clinică / cabinet')).toHaveAccessibleDescription('Clinic name must have at least 2 characters');
    expect(screen.getByLabelText('Ani de experiență')).toHaveAccessibleDescription('Experience cannot be negative');
    expect(screen.getByLabelText('Tarif online (lei)')).toHaveAccessibleDescription('Prețul nu poate fi negativ');
    expect(screen.getByText('Durata minimă a unei consultații este 5 minute')).toBeInTheDocument();
    for (const request of [contact, professional, specialty, consultation]) expect(request).not.toHaveBeenCalled();
  });

  it('reports a partial save, keeps all edits, and retries only the changes still needed', async () => {
    const contact = vi.spyOn(profileApi, 'update');
    const professional = vi.spyOn(doctorAccountApi, 'update');
    const specialty = vi.spyOn(doctorAccountApi, 'changeSpecialty');
    const consultation = vi.spyOn(doctorAccountApi, 'saveConsultation');
    server.use(http.put('/api/doctors/me/consultation-types/:id', () =>
      HttpResponse.json({ message: 'Serviciul tarifelor nu răspunde.' }, { status: 503 }), { once: true }));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    await screen.findByLabelText('Prenume');
    await replace(user, 'Prenume', 'Ana');
    await replace(user, 'Clinică / cabinet', 'Clinica Nouă');
    await user.click(await screen.findByRole('checkbox', { name: 'Dermatologie' }));
    await user.click(screen.getByRole('checkbox', { name: 'Cardiologie' }));
    await replace(user, 'Tarif online (lei)', '199');
    await user.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Salvare parțială.');
    expect(screen.getByRole('alert')).toHaveTextContent('consultația online');
    expect(screen.getByRole('alert')).toHaveTextContent('Serviciul tarifelor nu răspunde.');
    expect(screen.queryByText(successMessage)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Prenume')).toHaveValue('Ana');
    expect(screen.getByLabelText('Clinică / cabinet')).toHaveValue('Clinica Nouă');
    expect(screen.getByRole('checkbox', { name: 'Dermatologie' })).toBeChecked();
    expect(screen.getByLabelText('Tarif online (lei)')).toHaveValue(199);
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toBeInTheDocument();
    expect(contact).toHaveBeenCalledTimes(1);
    expect(professional).toHaveBeenCalledTimes(1);
    expect(specialty).toHaveBeenCalledTimes(2);
    expect(consultation).toHaveBeenCalledTimes(2);
  });

  it('recovers when a specialty was saved but its response was lost', async () => {
    const changeSpecialty = doctorAccountApi.changeSpecialty.bind(doctorAccountApi);
    const change = vi.spyOn(doctorAccountApi, 'changeSpecialty');
    change.mockImplementationOnce(async (...args) => {
      await changeSpecialty(...args);
      throw new Error('Conexiune întreruptă.');
    });
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    await user.click(await screen.findByRole('checkbox', { name: 'Dermatologie' }));
    await user.click(screen.getByRole('checkbox', { name: 'Cardiologie' }));
    await user.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Conexiune întreruptă.');
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toBeInTheDocument();
    expect(change.mock.calls.map(([action]) => action)).toEqual(['add', 'remove']);
  });

  it('keeps entered values after the first write fails and allows retrying', async () => {
    server.use(http.put('/api/users/profile', () =>
      HttpResponse.json({ message: 'Încearcă mai târziu.' }, { status: 503 }), { once: true }));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    await screen.findByLabelText('Prenume');
    await replace(user, 'Prenume', 'Ana');
    await replace(user, 'Clinică / cabinet', 'Clinica Nouă');
    await user.click(saveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('Încearcă mai târziu.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('Salvare parțială.');
    expect(screen.getByLabelText('Prenume')).toHaveValue('Ana');
    expect(screen.getByLabelText('Clinică / cabinet')).toHaveValue('Clinica Nouă');
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toBeInTheDocument();
  });

  it('does not send writes for unchanged fields', async () => {
    const contact = vi.spyOn(profileApi, 'update');
    const professional = vi.spyOn(doctorAccountApi, 'update');
    const specialty = vi.spyOn(doctorAccountApi, 'changeSpecialty');
    const consultation = vi.spyOn(doctorAccountApi, 'saveConsultation');
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    await screen.findByLabelText('Prenume');
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toBeInTheDocument();
    for (const request of [contact, professional, specialty, consultation]) expect(request).not.toHaveBeenCalled();
  });

  it('configures a missing consultation type as part of the final save', async () => {
    const session = await signIn();
    const profile = await doctorAccountApi.get(session.token ?? null);
    const create = vi.fn();
    server.use(
      http.get('/api/doctors/me', () => HttpResponse.json({ ...profile, consultationTypes: [] })),
      http.post('/api/doctors/me/consultation-types', async ({ request }) => {
        const body = await request.json() as object;
        create(body);
        return HttpResponse.json({ ...body, id: 'new-online-type' }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderProfile();
    await user.click(await screen.findByRole('button', { name: 'Configurează consultația online' }));
    await user.click(screen.getByRole('button', { name: 'Anulează configurarea' }));
    expect(screen.queryByLabelText('Tarif online (lei)')).not.toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Configurează consultația online' }));
    await user.type(screen.getByLabelText('Tarif online (lei)'), '150');
    await user.type(screen.getByLabelText('Durată online (minute)'), '20');
    expect(create).not.toHaveBeenCalled();
    await user.click(saveButton());
    expect(await screen.findByText(successMessage)).toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ type: 'ONLINE', durationMinutes: 20, price: 150 });
  });

  it('retries a failed profile request', async () => {
    server.use(http.get('/api/doctors/me', () => new HttpResponse(null, { status: 500 }), { once: true }));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    expect(await screen.findByText('Profilul profesional nu a putut fi încărcat.')).toHaveAttribute('role', 'alert');
    await user.click(screen.getByRole('button', { name: 'Reîncarcă profilul profesional' }));
    expect(await screen.findByLabelText('Prenume')).toBeInTheDocument();
  });

  it('retries specialty loading without discarding edited fields', async () => {
    server.use(http.get('/api/specialties', () => new HttpResponse(null, { status: 500 }), { once: true }));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    expect(await screen.findByText('Lista specialităților nu a putut fi încărcată.')).toBeInTheDocument();
    await replace(user, 'Clinică / cabinet', 'Clinica Nouă');
    expect(screen.getByRole('checkbox', { name: 'Cardiologie' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Reîncarcă specialitățile' }));
    expect(await screen.findByRole('checkbox', { name: 'Dermatologie' })).toBeInTheDocument();
    expect(screen.getByLabelText('Clinică / cabinet')).toHaveValue('Clinica Nouă');
  });

  it.each(['patient', 'admin'])('keeps the contact form and avoids doctor endpoints for a %s account', async (role) => {
    const request = vi.fn();
    server.use(http.get('/api/doctors/me', () => { request(); return HttpResponse.json({}); }));
    await signIn(role);
    renderProfile();
    await screen.findByLabelText('First name');
    expect(screen.queryByRole('heading', { name: 'Profil profesional medic' })).not.toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });
});
