import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';
import { Input } from './text-input';
import { ErrorMessage } from './error-message';
import { Alert, AlertTitle, AlertDescription } from './feedback-alert';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './card';

describe('Button', () => {
  it('supports keyboard activation and forwards its ref', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref} onClick={onClick}>Confirmă</Button>);
    await user.tab();
    expect(ref.current).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('prevents disabled actions', async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Trimite</Button>);
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('does not submit a form unless explicitly requested', async () => {
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(<form onSubmit={onSubmit}><Button>Înapoi</Button><Button type="submit">Salvează</Button></form>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Înapoi' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Salvează' }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('styles a link through asChild without nesting a button', () => {
    render(<Button asChild variant="outline" className="h-12"><a href="/search">Caută</a></Button>);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/search');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveClass('h-12');
    expect(screen.getByRole('link')).not.toHaveClass('h-10');
  });
});

describe('Input and ErrorMessage', () => {
  it('supports labels, typing, refs and error descriptions', async () => {
    const ref = createRef<HTMLInputElement>();
    render(<><label htmlFor="email">Email</label><Input ref={ref} id="email" type="email" aria-invalid aria-describedby="email-error" /><ErrorMessage id="email-error">Email invalid.</ErrorMessage></>);
    const user = userEvent.setup();
    await user.click(screen.getByText('Email', { selector: 'label' }));
    expect(ref.current).toHaveFocus();
    await user.type(screen.getByRole('textbox'), 'ana@example.com');
    expect(ref.current).toHaveValue('ana@example.com');
    expect(ref.current).toBeInvalid();
    expect(ref.current).toHaveAccessibleDescription('Email invalid.');
    expect(screen.getByRole('alert')).toHaveTextContent('Email invalid.');
  });

  it('supports password masking, disabled and read-only fields', async () => {
    render(<><Input aria-label="Parolă" type="password" /><Input aria-label="Dezactivat" disabled /><Input aria-label="Fix" readOnly value="Ana" /></>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Parolă'), 'secret');
    expect(screen.getByLabelText('Parolă')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Parolă')).toHaveValue('secret');
    await user.type(screen.getByLabelText('Dezactivat'), 'test');
    expect(screen.getByLabelText('Dezactivat')).toHaveValue('');
    await user.type(screen.getByLabelText('Fix'), 'test');
    expect(screen.getByLabelText('Fix')).toHaveValue('Ana');
  });

  it('does not create empty alerts', () => {
    const { rerender } = render(<ErrorMessage />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<ErrorMessage>{false}</ErrorMessage>);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('Card and Alert', () => {
  it('composes a doctor card with an accessible action and forwards the heading ref', async () => {
    const ref = createRef<HTMLHeadingElement>();
    const onClick = vi.fn();
    render(<Card className="p-2"><CardHeader><CardTitle ref={ref}>Dr. Mara Ionescu</CardTitle><CardDescription>Dermatologie</CardDescription></CardHeader><CardContent>200 lei</CardContent><CardFooter><Button onClick={onClick}>Vezi profil</Button></CardFooter></Card>);
    expect(ref.current).toBe(screen.getByRole('heading', { name: 'Dr. Mara Ionescu' }));
    expect(screen.getByText('Dermatologie')).toBeVisible();
    expect(screen.getByText('200 lei')).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('announces a general error with title and explanation', () => {
    render(<Alert variant="destructive"><AlertTitle>Interval ocupat</AlertTitle><AlertDescription>Alege alt interval.</AlertDescription></Alert>);
    expect(screen.getByRole('alert')).toHaveTextContent('Interval ocupat');
    expect(screen.getByRole('alert')).toHaveTextContent('Alege alt interval.');
  });
});
