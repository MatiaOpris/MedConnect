import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { server } from '@/mocks/server';
import { DoctorProfilePage } from './DoctorProfilePage';
import type { DoctorProfileDetails } from './doctorProfileApi';

function renderProfile(id = 'doc-1') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/doctors/${id}`]}>
        <Routes><Route path="/doctors/:id" element={<DoctorProfilePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const profileWithoutConsultations: DoctorProfileDetails = {
  id: 'doc-2',
  clinicName: 'Clinica Centrală',
  city: 'Cluj-Napoca',
  experienceYears: 0,
  bio: null,
  user: { firstName: 'Mara', lastName: 'Ionescu' },
  specialties: [],
  consultationTypes: [],
};

describe('Doctor profile', () => {
  it('loads the doctor from the URL and shows the configured durations and prices', async () => {
    renderProfile();

    expect(screen.getByRole('status')).toHaveTextContent('Se încarcă profilul medicului');
    expect(await screen.findByRole('heading', { name: 'Dr. Andrei Popescu' })).toBeInTheDocument();
    expect(screen.getByText('CardioMed Center · București')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Specialități' })).getByText('Cardiologie')).toBeInTheDocument();
    expect(screen.getByText('12 ani de experiență')).toBeInTheDocument();
    const consultationsHeading = screen.getByRole('heading', { name: 'Consultații' });
    const consultationsCard = consultationsHeading.closest('div')!;
    expect(within(consultationsCard).getByText('Online').parentElement).toHaveTextContent('20 min · 180 lei');
    expect(within(consultationsCard).getByText('La cabinet').parentElement).toHaveTextContent('30 min · 250 lei');
    expect(screen.getByRole('button', { name: 'Alege un interval' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Înapoi la rezultate' })).toHaveAttribute('href', '/search');
  });

  it('formats a Prisma decimal price and only shows consultation types returned by the API', async () => {
    const profile: DoctorProfileDetails = {
      ...profileWithoutConsultations,
      consultationTypes: [{ type: 'IN_PERSON', durationMinutes: 45, price: '215.50' }],
    };
    server.use(http.get('/api/doctors/doc-2', () => HttpResponse.json(profile)));
    renderProfile('doc-2');

    expect(await screen.findByText('45 min · 215,5 lei')).toBeInTheDocument();
    expect(screen.queryByText('Online')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Despre medic' })).not.toBeInTheDocument();
  });

  it('shows an empty state without fallback prices when no consultation types are configured', async () => {
    server.use(http.get('/api/doctors/doc-2', () => HttpResponse.json(profileWithoutConsultations)));
    renderProfile('doc-2');

    expect(await screen.findByText('Medicul nu are tipuri de consultație configurate.')).toBeInTheDocument();
    expect(screen.queryByText(/\b(?:lei|min)\b/)).not.toBeInTheDocument();
  });

  it('shows a not-found message for an unknown doctor', async () => {
    renderProfile('unknown');

    expect(await screen.findByRole('heading', { name: 'Profilul medicului nu a fost găsit.' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Alege un interval' })).not.toBeInTheDocument();
  });

  it('lets the patient retry a temporary API failure', async () => {
    server.use(http.get('/api/doctors/doc-1', () => HttpResponse.json({}, { status: 500 }), { once: true }));
    renderProfile();

    expect(await screen.findByRole('alert')).toHaveTextContent('Profilul nu a putut fi încărcat.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Încearcă din nou' }));
    expect(await screen.findByRole('heading', { name: 'Dr. Andrei Popescu' })).toBeInTheDocument();
  });
});
