import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { describe, it, expect, beforeEach } from 'vitest';
import { server } from '@/mocks/server';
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

  describe('pagination and sorting', () => {
    const manyDoctors = Array.from({ length: 12 }, (_, i) => ({
      id: `bulk-${i}`,
      clinicName: 'Clinica',
      city: 'București',
      experienceYears: 5,
      bio: null,
      user: { firstName: 'Ion', lastName: `Nume${String(i).padStart(2, '0')}` },
      specialties: [{ specialty: { id: 'spec-1', name: 'Cardiologie' } }],
      consultationTypes: [],
    }));
    let requests: URL[] = [];

    beforeEach(() => {
      requests = [];
      server.use(
        http.get('/api/doctors/search', ({ request }) => {
          const url = new URL(request.url);
          requests.push(url);
          const page = Number(url.searchParams.get('page') ?? 1);
          const limit = Number(url.searchParams.get('limit') ?? 10);
          return HttpResponse.json({
            data: manyDoctors.slice((page - 1) * limit, page * limit),
            meta: { total: 12, page, limit, totalPages: 2 },
          });
        }),
      );
    });

    it('shows pagination, loads next page and resets to page 1 when a filter changes', async () => {
      const user = userEvent.setup();
      renderPage();

      expect(await screen.findByText('Pagina 1 din 2')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

      await user.click(screen.getByRole('button', { name: 'Următor' }));

      expect(await screen.findByText('Pagina 2 din 2')).toBeInTheDocument();
      expect(await screen.findByText('Dr. Ion Nume11')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Următor' })).toBeDisabled();

      await user.type(screen.getByLabelText(/căutare după nume sau clinică/i), 'N');

      await waitFor(() => {
        expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
        expect(requests.at(-1)?.searchParams.get('query')).toBe('N');
      });
    });

    it('sends the selected sort to the API and resets the page', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Următor' }));
      expect(await screen.findByText('Pagina 2 din 2')).toBeInTheDocument();

      await user.selectOptions(screen.getByLabelText('Sortare'), 'name_desc');

      await waitFor(() => {
        expect(requests.at(-1)?.searchParams.get('sort')).toBe('name_desc');
        expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
      });
    });

    it('sends the selected consultation type, resets the page and clears it on reset', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Următor' }));
      expect(await screen.findByText('Pagina 2 din 2')).toBeInTheDocument();
      expect(requests.at(-1)?.searchParams.has('consultationType')).toBe(false);

      const select = screen.getByLabelText('Filtru după tip consultație');
      await user.selectOptions(select, 'IN_PERSON');

      await waitFor(() => {
        expect(requests.at(-1)?.searchParams.get('consultationType')).toBe('IN_PERSON');
        expect(requests.at(-1)?.searchParams.get('page')).toBe('1');
      });

      await user.click(screen.getByRole('button', { name: /resetează filtrele/i }));

      expect(select).toHaveValue('');
      await waitFor(() => {
        expect(requests.at(-1)?.searchParams.has('consultationType')).toBe(false);
      });
    });

    it('hides pagination when everything fits one page', async () => {
      server.use(
        http.get('/api/doctors/search', () =>
          HttpResponse.json({
            data: manyDoctors.slice(0, 2),
            meta: { total: 2, page: 1, limit: 10, totalPages: 1 },
          }),
        ),
      );
      renderPage();

      expect(await screen.findByText('Dr. Ion Nume00')).toBeInTheDocument();
      expect(screen.queryByText(/Pagina \d+ din/)).not.toBeInTheDocument();
    });
  });
});
