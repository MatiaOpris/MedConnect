import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Activity, Calendar, Search, LogIn, LogOut, Shield } from 'lucide-react';
import { Button } from '../ui/button';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../../features/auth/context/AuthContext';
import type { UserRole } from '../../features/auth/types/auth';

export function Header() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const role: UserRole = user?.role || 'patient';

  const roleBadgeStyles: Record<UserRole, string> = {
    patient: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300',
    doctor: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300',
    admin: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950 dark:text-purple-300',
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-y-2 px-4 py-2 lg:h-16 lg:flex-nowrap lg:py-0">
        <Link to="/" className="flex items-center gap-2.5 font-bold text-xl tracking-tight text-primary">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <Activity className="h-5 w-5" />
          </div>
          <span>MedConnect</span>
        </Link>

        <nav
          aria-label="Navigare principală"
          className="order-last flex w-full flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-muted-foreground lg:order-none lg:w-auto lg:gap-6"
        >
          <Link to="/search" className="transition-colors hover:text-foreground flex items-center gap-1.5">
            <Search className="h-4 w-4" />
            Căutare Medici
          </Link>
          <NavLink to="/appointments" className="flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-secondary-foreground">
            <Calendar className="h-4 w-4" />
            Programările Mele
          </NavLink>
          {isAuthenticated && (
            <>
              <Link to="/dashboard" className="transition-colors hover:text-foreground flex items-center gap-1.5 font-semibold text-primary">
                <Activity className="h-4 w-4" />
                Dashboard
              </Link>
              <Link to="/profile" className="transition-colors hover:text-foreground">My profile</Link>
            </>
          )}
          <Link to="/ai-triage" className="transition-colors hover:text-foreground flex items-center gap-1.5 text-primary font-semibold">
            <span>✨ Triaj AI</span>
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          {isAuthenticated ? (
            <div className="flex items-center gap-3">
              <span className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${roleBadgeStyles[role]}`}>
                <Shield className="h-3 w-3" />
                <span className="capitalize">{role}</span>
              </span>
              <span className="hidden md:inline text-xs font-medium text-muted-foreground max-w-[140px] truncate" title={user?.email}>
                {user?.email}
              </span>
              <Button variant="outline" size="sm" onClick={handleLogout} className="flex items-center gap-1.5">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/login')} className="flex items-center gap-1.5">
                <LogIn className="h-4 w-4" />
                Sign in
              </Button>
              <Button size="sm" onClick={() => navigate('/register')}>
                Create account
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
