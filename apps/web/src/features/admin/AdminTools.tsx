import { Link } from 'react-router-dom';
import { Calendar, ExternalLink, Search, Stethoscope } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const tools = [
  {
    href: '/search',
    title: 'Director & Verificare Medici',
    description: 'Explorează toți medicii activi, filtrează după oraș și specialități medicale.',
    icon: Search,
  },
  {
    href: '/appointments',
    title: 'Toate Programările',
    description: 'Monitorizează consultațiile pacienților, starea programărilor și telemedicina.',
    icon: Calendar,
  },
  {
    href: '/admin/specialties',
    title: 'Gestionare specialități',
    description: 'Adaugă și actualizează specialitățile medicale disponibile.',
    icon: Stethoscope,
  },
];

export function AdminTools() {
  return (
    <section aria-label="Instrumente și gestiune" className="space-y-4">
      <h2 className="text-lg font-bold text-foreground">Instrumente & Gestiune</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tools.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} to={href} className="group">
            <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="group-hover:text-primary transition-colors">{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
        <a href="http://localhost:4000/api/docs" target="_blank" rel="noreferrer" className="group">
          <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ExternalLink className="h-5 w-5" />
              </div>
              <CardTitle className="group-hover:text-primary transition-colors flex items-center gap-1.5">
                Documentație API Swagger
              </CardTitle>
              <CardDescription>Documentația interactivă OpenAPI pentru dezvoltatori și administratorul de sistem.</CardDescription>
            </CardHeader>
          </Card>
        </a>
      </div>
    </section>
  );
}
