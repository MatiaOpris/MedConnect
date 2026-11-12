import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { server } from '../../mocks/server';
import { authApi } from '../auth/api/authApi';
import { AuthProvider } from '../auth/context/AuthContext';
import { ProfilePage } from './ProfilePage';

function renderProfile() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider><MemoryRouter><ProfilePage /></MemoryRouter></AuthProvider>
    </QueryClientProvider>,
  );
}

async function signIn() {
  const session = await authApi.login({ email: 'patient@medconnect.org', password: 'ValidPassword123' });
  localStorage.setItem('medconnect_auth', JSON.stringify(session));
}

describe('Editable profile', () => {
  it('prompts guests to sign in', () => {
    renderProfile();
    expect(screen.getByRole('link', { name: 'sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('loads, saves and reloads the authenticated user’s contact details', async () => {
    await signIn();
    const user = userEvent.setup();
    const { unmount } = renderProfile();
    const firstName = await screen.findByLabelText('First name');
    expect(firstName).toHaveValue('Sarah');
    expect(screen.getByLabelText('Last name')).toHaveValue('Connor');
    expect(screen.getByLabelText('Email address')).toHaveAttribute('readonly');
    await user.clear(firstName);
    await user.type(firstName, 'Ana');
    await user.type(screen.getByLabelText('Phone number'), '+40 721 123 456');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Profile saved successfully.')).toHaveAttribute('role', 'status');

    unmount();
    renderProfile();
    expect(await screen.findByLabelText('First name')).toHaveValue('Ana');
    expect(screen.getByLabelText('Phone number')).toHaveValue('+40 721 123 456');
  });

  it('shows field errors and blocks invalid updates', async () => {
    const update = vi.fn();
    server.use(http.put('/api/users/profile', () => {
      update();
      return HttpResponse.json({}, { status: 500 });
    }));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    const firstName = await screen.findByLabelText('First name');
    await user.clear(firstName);
    await user.type(screen.getByLabelText('Phone number'), 'invalid');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter at least 2 characters.')).toBeInTheDocument();
    expect(firstName).toHaveAccessibleDescription('Enter at least 2 characters.');
    expect(screen.getByLabelText('Phone number')).toHaveAccessibleDescription('Enter a valid phone number with 7 to 15 digits.');
    expect(update).not.toHaveBeenCalled();
  });

  it('keeps the edited value when the API rejects a save', async () => {
    server.use(http.put('/api/users/profile', () => HttpResponse.json({ message: 'Try again later.' }, { status: 500 })));
    await signIn();
    const user = userEvent.setup();
    renderProfile();
    const firstName = await screen.findByLabelText('First name');
    await user.clear(firstName);
    await user.type(firstName, 'Ana');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again later.');
    expect(firstName).toHaveValue('Ana');
  });
});
