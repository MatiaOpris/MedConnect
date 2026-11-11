import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect } from 'vitest';
import { UiShowcase } from './UiShowcase';

describe('UI showcase', () => {
  it('rejects an empty email and accepts a valid one without sending data', async () => {
    const user = userEvent.setup();
    render(<UiShowcase />);
    await user.click(screen.getByRole('button', { name: 'Verifică formularul' }));
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Introdu o adresă de email validă.');
    await user.type(screen.getByLabelText('Email'), 'ana@example.com');
    await user.click(screen.getByRole('button', { name: 'Verifică formularul' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Formular valid.');
  });

  it('displays a slot conflict, disables submission and can reset the example', async () => {
    const user = userEvent.setup();
    render(<UiShowcase />);
    const submit = screen.getByRole('button', { name: 'Trimite cererea demo' });
    await user.click(submit);
    expect(submit).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Intervalul de la 10:00 a fost rezervat');
    await user.click(screen.getByRole('button', { name: 'Resetează exemplul' }));
    expect(submit).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
