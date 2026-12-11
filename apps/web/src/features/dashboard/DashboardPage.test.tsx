import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, beforeEach } from 'vitest';
import { AuthProvider } from '../auth/context/AuthContext';
import { DashboardPage } from './DashboardPage';
import type { UserRole } from '../auth/types/auth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { resetMockAdminDoctors } from '@/mocks/handlers';

function renderDashboard(role: UserRole = 'patient', email = 'test@medconnect.local', name = 'Test User') {
  localStorage.setItem(
    'medconnect_auth',
    JSON.stringify({
      user: { id: `user-${role}-1`, email, name, role },
      token: `mock-jwt-token-user-${role}-1-1`,
    })
  );

  return render(
    <QueryClientProvider client={new QueryClient()}><AuthProvider>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </AuthProvider></QueryClientProvider>
  );
}

describe('DashboardPage - Role-Based Views', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockAdminDoctors();
  });

  it('renders patient view with quick services and guides', () => {
    renderDashboard('patient', 'pacient@medconnect.local', 'Ioan Popa');

    expect(screen.getByText('Portal Pacient')).toBeInTheDocument();
    expect(screen.getByText('Bun venit, Ioan Popa!')).toBeInTheDocument();
    expect(screen.getByText('Servicii Disponibile')).toBeInTheDocument();
    expect(screen.getByText('Caută un Medic')).toBeInTheDocument();
    expect(screen.getByText('Triaj Simptome AI')).toBeInTheDocument();
    expect(screen.getByText('Dosar & Date Medicale')).toBeInTheDocument();
    expect(screen.getByText('Cum funcționează MedConnect')).toBeInTheDocument();
  });

  it('renders doctor view with practice management actions', () => {
    renderDashboard('doctor', 'dr.popescu@medconnect.local', 'Andrei Popescu');

    expect(screen.getByText('Portal Medic')).toBeInTheDocument();
    expect(screen.getByText('Bun venit, Dr. Andrei Popescu!')).toBeInTheDocument();
    expect(screen.getByText('Acțiuni Rapide Medic')).toBeInTheDocument();
    expect(screen.getByText('Agenda Programărilor')).toBeInTheDocument();
    expect(screen.getByText('Program de Lucru')).toBeInTheDocument();
    expect(screen.getByText('Profil Medic & Tarife')).toBeInTheDocument();
    expect(screen.getByText('Ghid pentru Telemedicină & Consultații')).toBeInTheDocument();
  });

  it('renders admin view with platform KPIs, pending doctor approvals, and allows approving a doctor', async () => {
    const user = userEvent.setup();
    renderDashboard('admin', 'admin@medconnect.local', 'Admin');

    expect(screen.getByText('Panou Administrare')).toBeInTheDocument();
    expect(screen.getByText('Panou de Administrare MedConnect')).toBeInTheDocument();
    const tools = screen.getByRole('region', { name: 'Instrumente și gestiune' });
    expect(within(tools).getByRole('link', { name: /Gestionare specialități/ })).toHaveAttribute('href', '/admin/specialties');
    expect(screen.getByText('Indicatori Platformă')).toBeInTheDocument();

    // Verify KPI cards
    expect(screen.getByText('Total Utilizatori')).toBeInTheDocument();
    expect(screen.getByText('Medici Activi')).toBeInTheDocument();
    expect(screen.getByText('Medici în Așteptare')).toBeInTheDocument();
    expect(screen.getByText('Programări Astăzi')).toBeInTheDocument();

    // Verify pending doctor from mock data (Dr. Radu Vasilescu from Timișoara)
    const doctorName = await screen.findByText(/Dr\. Radu Vasilescu/i);
    expect(doctorName).toBeInTheDocument();
    expect(screen.getByText(/Timișoara/i)).toBeInTheDocument();

    // Approve the pending doctor
    const approveBtn = screen.getByRole('button', { name: /Aprobă Medic/i });
    await user.click(approveBtn);

    // Verify success feedback
    expect(
      await screen.findByText('Medicul a fost aprobat cu succes și poate primi programări.')
    ).toBeInTheDocument();
  });
});
