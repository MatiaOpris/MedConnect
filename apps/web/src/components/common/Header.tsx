import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Calendar, Search, User, LogIn } from 'lucide-react';
import { Button } from '../ui/button';
import { ThemeToggle } from './ThemeToggle';

export function Header() {
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container max-w-6xl mx-auto flex h-16 items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2.5 font-bold text-xl tracking-tight text-primary">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <Activity className="h-5 w-5" />
          </div>
          <span>MedConnect</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
          <Link to="/search" className="transition-colors hover:text-foreground flex items-center gap-1.5">
            <Search className="h-4 w-4" />
            Căutare Medici
          </Link>
          <Link to="/appointments" className="transition-colors hover:text-foreground flex items-center gap-1.5">
            <Calendar className="h-4 w-4" />
            Programările Mele
          </Link>
          <Link to="/ai-triage" className="transition-colors hover:text-foreground flex items-center gap-1.5 text-primary font-semibold">
            <span>✨ Triaj AI</span>
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Button variant="outline" size="sm" onClick={() => navigate('/login')} className="flex items-center gap-1.5">
            <LogIn className="h-4 w-4" />
            Autentificare
          </Button>
          <Button size="sm" onClick={() => navigate('/register')}>
            Înregistrare
          </Button>
        </div>
      </div>
    </header>
  );
}
