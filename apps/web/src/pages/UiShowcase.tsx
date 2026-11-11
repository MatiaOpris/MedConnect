import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { Input } from '@/components/ui/text-input';
import { ErrorMessage } from '@/components/ui/error-message';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/feedback-alert';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';

export function UiShowcase() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [conflict, setConflict] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    setError(valid ? '' : 'Introdu o adresă de email validă.');
    setSent(valid);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 pb-48">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">MedConnect / Componente S1</p>
        <h1 className="text-3xl font-bold">Componente de bază</h1>
        <p className="text-muted-foreground">Exemple interactive cu date fictive, inspirate din Demo 1.</p>
      </header>

      <Card>
        <CardHeader><CardTitle>Butoane</CardTitle><CardDescription>Variante, dimensiuni și stare dezactivată.</CardDescription></CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button>Creează cont</Button>
          <Button variant="secondary">Selectat</Button>
          <Button variant="outline">Vezi profil</Button>
          <Button variant="ghost">Înapoi</Button>
          <Button variant="link" asChild><a href="#formular">Autentifică-te</a></Button>
          <Button variant="destructive">Refuză</Button>
          <Button disabled>Trimite cererea</Button>
          <Button size="sm">Mic</Button>
          <Button size="lg">Mare</Button>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card id="formular">
          <CardHeader><CardTitle>Câmpuri și validare</CardTitle><CardDescription>Trimite formularul gol pentru a verifica eroarea.</CardDescription></CardHeader>
          <CardContent>
            <form noValidate onSubmit={submit} className="space-y-4">
              <div className="space-y-2">
                <label htmlFor="demo-name" className="text-sm font-medium">Nume complet</label>
                <Input id="demo-name" name="name" autoComplete="name" placeholder="Ana Pop" />
              </div>
              <div className="space-y-2">
                <label htmlFor="demo-email" className="text-sm font-medium">Email</label>
                <Input id="demo-email" name="email" type="email" autoComplete="email" placeholder="ana@example.com"
                  value={email} onChange={(event) => { setEmail(event.target.value); setSent(false); setError(''); }}
                  aria-invalid={!!error} aria-describedby={error ? 'demo-email-error' : 'demo-email-hint'} />
                <p id="demo-email-hint" className="text-sm text-muted-foreground">Folosește o adresă fictivă pentru acest exemplu.</p>
                <ErrorMessage id="demo-email-error">{error}</ErrorMessage>
              </div>
              <div className="space-y-2">
                <label htmlFor="demo-password" className="text-sm font-medium">Parolă</label>
                <Input id="demo-password" type="password" autoComplete="new-password" placeholder="Alege o parolă" />
              </div>
              <div className="space-y-2">
                <label htmlFor="demo-disabled" className="text-sm font-medium">Câmp dezactivat</label>
                <Input id="demo-disabled" disabled value="Doar pentru demonstrație" />
              </div>
              <CheckboxField label="Am citit instrucțiunile" description="Exemplu de bifă cu text explicativ." />
              <Button type="submit">Verifică formularul</Button>
              {sent && <p role="status" className="text-sm text-primary">Formular valid. Nu au fost trimise date.</p>}
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><p className="text-xs font-semibold uppercase tracking-widest text-primary">Dermatologie</p><CardTitle>Dr. Mara Ionescu</CardTitle><CardDescription>Clinica Centrală · Cluj-Napoca</CardDescription></CardHeader>
            <CardContent className="space-y-3"><p className="text-sm">8 ani de experiență. Consultații la cabinet și online.</p><p className="font-semibold">Online · 20 min · 200 lei</p></CardContent>
            <CardFooter><Button asChild variant="outline"><a href="#programare">Alege un interval</a></Button></CardFooter>
          </Card>
          <Card id="programare">
            <CardHeader><CardTitle>Sumar programare</CardTitle><CardDescription>Dr. Mara Ionescu · Online</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm">18 noiembrie 2026 · 10:00–10:20 · Ora României</p>
              {conflict && <Alert variant="destructive"><AlertTitle>Intervalul de la 10:00 a fost rezervat</AlertTitle><AlertDescription>Selectează un alt interval disponibil pentru a continua.</AlertDescription></Alert>}
              <Button disabled={conflict} onClick={() => setConflict(true)}>Trimite cererea demo</Button>
              {conflict && <Button variant="outline" onClick={() => setConflict(false)}>Resetează exemplul</Button>}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
