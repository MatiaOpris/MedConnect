import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, beforeEach } from 'vitest';
import { DoctorSearchPage } from './DoctorSearchPage';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/search']}>
        <DoctorSearchPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('DoctorSearchPage', () => {
  beforeEach(() => {
    // any setup if needed
  });

  it('renders search bar, specialty selector, city input, and doctors list', async () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: /căutare medici specialiști/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/căutare după nume sau clinică/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/filtru după specialitate/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/filtru după oraș/i)).toBeInTheDocument();

    // Verify doctors are loaded from mock
    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();
    expect(screen.getByText('Dr. Elena Dumitrescu')).toBeInTheDocument();
    expect(screen.getByText('Dr. Radu Ionescu')).toBeInTheDocument();
  });

  it('filters doctors by name search input', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/căutare după nume sau clinică/i);
    await user.type(searchInput, 'Elena');

    await waitFor(() => {
      expect(screen.getByText('Dr. Elena Dumitrescu')).toBeInTheDocument();
      expect(screen.queryByText('Dr. Andrei Popescu')).not.toBeInTheDocument();
      expect(screen.queryByText('Dr. Radu Ionescu')).not.toBeInTheDocument();
    });
  });

  it('filters doctors by specialty dropdown', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const specialtySelect = screen.getByLabelText(/filtru după specialitate/i);
    // Select Cardiologie (spec-1)
    await user.selectOptions(specialtySelect, 'spec-1');

    await waitFor(() => {
      expect(screen.getByText('Dr. Andrei Popescu')).toBeInTheDocument();
      expect(screen.queryByText('Dr. Elena Dumitrescu')).not.toBeInTheDocument();
    });
  });

  it('shows friendly empty state when no doctors match filters and allows reset', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/căutare după nume sau clinică/i);
    await user.type(searchInput, 'NumeInexistentCompletXYZ');

    expect(await screen.findByText(/nu am găsit niciun medic/i)).toBeInTheDocument();
    expect(screen.getByText(/nu există medici aprobați care să corespundă criteriilor/i)).toBeInTheDocument();

    // Reset button
    const resetButton = screen.getByRole('button', { name: /resetează toate filtrele/i });
    await user.click(resetButton);

    await waitFor(() => {
      expect(screen.getByText('Dr. Andrei Popescu')).toBeInTheDocument();
    });
  });

  it('filters doctors when clicking a popular city chip', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Dr. Andrei Popescu')).toBeInTheDocument();

    const clujButton = screen.getByRole('button', { name: 'Cluj-Napoca' });
    await user.click(clujButton);

    await waitFor(() => {
      expect(screen.getByText('Dr. Elena Dumitrescu')).toBeInTheDocument();
      expect(screen.queryByText('Dr. Andrei Popescu')).not.toBeInTheDocument();
    });
  });
});
