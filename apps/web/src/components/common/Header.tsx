import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Activity, Calendar, Search, LogIn, LogOut, Shield, LayoutDashboard, Clock, User } from 'lucide-react';
import { Button } from '../ui/button';
import { ThemeToggle } from './ThemeToggle';
import { useAuth } from '../../features/auth/context/AuthContext';
import type { UserRole } from '../../features/auth/types/auth';

export function Header() {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  const role: UserRole = user?.role || 'patient';

  const roleBadgeStyles: Record<UserRole, string> = {
    patient: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    doctor: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    admin: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20',
  };

  const roleLabels: Record<UserRole, string> = {
    patient: 'Pacient',
    doctor: 'Medic',
    admin: 'Admin',
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors shrink-0 whitespace-nowrap ${
      isActive
        ? 'bg-secondary text-primary font-semibold'
        : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
    }`;

  const dashboardLabel =
    role === 'admin' ? 'Panou Admin' : role === 'doctor' ? 'Panou Medic' : 'Panou Pacient';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 md:h-16 md:flex-nowrap md:py-0">
        {/* Brand Logo */}
        <Link to="/" className="flex items-center gap-2.5 font-bold text-lg sm:text-xl tracking-tight text-primary shrink-0">
          <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            <Activity className="h-5 w-5" />
          </div>
          <span>MedConnect</span>
        </Link>

        {/* Unified Single-Row Navigation */}
        <nav
          aria-label="Navigare principală"
          className="order-3 flex w-full items-center gap-1 sm:gap-1.5 md:order-none md:w-auto md:gap-2 text-sm font-medium overflow-x-auto no-scrollbar py-1"
        >
          <NavLink to="/search" className={navLinkClass}>
            <Search className="h-4 w-4" />
            <span>Căutare Medici</span>
          </NavLink>

          <NavLink to="/appointments" className={navLinkClass}>
            <Calendar className="h-4 w-4" />
            <span>Programările Mele</span>
          </NavLink>

          {isAuthenticated && role === 'doctor' && (
            <NavLink to="/schedule" className={navLinkClass}>
              <Clock className="h-4 w-4" />
              <span>Program de Lucru</span>
            </NavLink>
          )}

          {isAuthenticated && (
            <>
              <NavLink to={role === 'admin' ? '/admin' : '/dashboard'} className={navLinkClass}>
                <LayoutDashboard className="h-4 w-4" />
                <span>{dashboardLabel}</span>
              </NavLink>
              <NavLink to="/profile" className={navLinkClass}>
                <User className="h-4 w-4" />
                <span>Profil</span>
              </NavLink>
            </>
          )}

          <NavLink to="/ai-triage" className={navLinkClass}>
            <span className="text-primary font-semibold">✨ Triaj AI</span>
          </NavLink>
        </nav>

        {/* Right Section: Theme + User / Auth */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeToggle />

          {isAuthenticated ? (
            <div className="flex items-center gap-2 sm:gap-3">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${roleBadgeStyles[role]}`}>
                <Shield className="h-3 w-3" />
                <span>{roleLabels[role]}</span>
              </span>
              <span className="hidden xl:inline text-xs font-medium text-muted-foreground max-w-[140px] truncate" title={user?.email}>
                {user?.email}
              </span>
              <Button variant="outline" size="sm" onClick={handleLogout} className="flex items-center gap-1.5" title="Deconectare">
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Deconectare</span>
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/login')} className="flex items-center gap-1.5">
                <LogIn className="h-4 w-4" />
                <span>Autentificare</span>
              </Button>
              <Button size="sm" onClick={() => navigate('/register')}>
                <span>Cont Nou</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
