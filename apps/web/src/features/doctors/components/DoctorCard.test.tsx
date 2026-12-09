import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { DoctorCard } from './DoctorCard';
import type { DoctorProfileDetails } from '../doctorProfileApi';

const mockDoctor: DoctorProfileDetails = {
  id: 'doc-42',
  clinicName: 'Clinica Sf. Maria',
  city: 'Cluj-Napoca',
  experienceYears: 8,
  bio: 'Medic specialist cardiolog.',
  user: {
    firstName: 'Maria',
    lastName: 'Ionescu',
    email: 'maria.ionescu@medconnect.local',
  },
  specialties: [
    { specialty: { id: 'spec-1', name: 'Cardiologie' } },
    { specialty: { id: 'spec-2', name: 'Medicină Internă' } },
  ],
  consultationTypes: [
    { type: 'ONLINE', durationMinutes: 20, price: 150 },
    { type: 'IN_PERSON', durationMinutes: 30, price: 220 },
  ],
};

function renderWithRouter(ui: React.ReactElement, initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={ui} />
        <Route path="/doctors/:id" element={<div data-testid="doctor-profile-destination">Profil Medic Destinație</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('DoctorCard component', () => {
  it('renders doctor name, specialties, clinic, city, and min price', () => {
    renderWithRouter(<DoctorCard doctor={mockDoctor} />);

    expect(screen.getByText('Dr. Maria Ionescu')).toBeInTheDocument();
    expect(screen.getByText('Cardiologie')).toBeInTheDocument();
    expect(screen.getByText('Medicină Internă')).toBeInTheDocument();
    expect(screen.getByText('Clinica Sf. Maria, Cluj-Napoca')).toBeInTheDocument();
    expect(screen.getByText('8 ani experiență')).toBeInTheDocument();
    expect(screen.getByText('De la 150 lei')).toBeInTheDocument();
    expect(screen.getByText('MI')).toBeInTheDocument(); // Initials
  });

  it('navigates to doctor profile when "Vezi profil" button is clicked', async () => {
    const user = userEvent.setup();
    renderWithRouter(<DoctorCard doctor={mockDoctor} />);

    const profileButton = screen.getByRole('link', { name: /vezi profil/i });
    expect(profileButton).toHaveAttribute('href', '/doctors/doc-42');

    await user.click(profileButton);
    expect(await screen.findByTestId('doctor-profile-destination')).toBeInTheDocument();
  });

  it('navigates to doctor profile when clicking anywhere on the card', async () => {
    const user = userEvent.setup();
    renderWithRouter(<DoctorCard doctor={mockDoctor} />);

    const card = screen.getByRole('article', { name: /card medic dr\. maria ionescu/i });
    await user.click(card);

    expect(await screen.findByTestId('doctor-profile-destination')).toBeInTheDocument();
  });

  it('lists consultation types with durations, Online first', () => {
    renderWithRouter(
      <DoctorCard
        doctor={{
          ...mockDoctor,
          consultationTypes: [
            { type: 'IN_PERSON', durationMinutes: 30, price: 220 },
            { type: 'ONLINE', durationMinutes: 20, price: 150 },
          ],
        }}
      />,
    );

    const list = screen.getByRole('list', { name: 'Tipuri de consultație' });
    const items = Array.from(list.querySelectorAll('li')).map((li) => li.textContent);
    expect(items).toEqual(['Online · 20 min', 'La cabinet · 30 min']);
  });

  it('does not render the consultation list when the doctor has no types', () => {
    renderWithRouter(<DoctorCard doctor={{ ...mockDoctor, consultationTypes: [] }} />);

    expect(screen.queryByRole('list', { name: 'Tipuri de consultație' })).not.toBeInTheDocument();
  });
});
