import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { server } from '@/mocks/server';
import { AiTriagePage } from './AiTriagePage';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AiTriagePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AiTriagePage', () => {
  it('shows validation error when symptoms are too short', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/simptomele tale/i), 'durere');
    await user.click(screen.getByRole('button', { name: /analizează simptomele/i }));

    expect(await screen.findByText(/cel puțin 10 caractere/i)).toBeInTheDocument();
  });

  it('submits symptoms and displays suggested specialty, disclaimer and search link', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/specialties', () =>
        HttpResponse.json([{ id: 'spec-cardio', name: 'Cardiologie' }]),
      ),
      http.post('/api/ai/triage', () =>
        HttpResponse.json({
          suggestedSpecialty: { id: 'spec-cardio', name: 'Cardiologie' },
          reasoning: 'Pe baza simptomelor descrise, vă recomandăm Cardiologie.',
          disclaimer: 'Sugestie orientativă, nu înlocuiește consultul medical.',
        }),
      ),
    );

    renderPage();
    await user.type(
      screen.getByLabelText(/simptomele tale/i),
      'Am palpitații frecvente și durere în piept.',
    );
    await user.click(screen.getByRole('button', { name: /analizează simptomele/i }));

    await waitFor(() => {
      expect(screen.getByText('Specialitate recomandată')).toBeInTheDocument();
    });
    expect(screen.getByText('Cardiologie')).toBeInTheDocument();
    expect(screen.getByText(/sugestie orientativă/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /caută medici de cardiologie/i })).toHaveAttribute(
      'href',
      '/search?specialtyId=spec-cardio',
    );
  });

  it('shows an error message when triage request fails', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/ai/triage', () => HttpResponse.json({ message: 'Server error' }, { status: 500 })),
    );

    renderPage();
    await user.type(
      screen.getByLabelText(/simptomele tale/i),
      'Am dureri de cap persistente de 3 zile.',
    );
    await user.click(screen.getByRole('button', { name: /analizează simptomele/i }));

    expect(await screen.findByText(/nu am putut procesa solicitarea de triaj/i)).toBeInTheDocument();
  });
});
