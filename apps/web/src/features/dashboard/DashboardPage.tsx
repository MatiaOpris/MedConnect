import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { AdminDoctorsPanel } from '../admin/AdminDoctorsPage';
import { ErrorMessage } from '@/components/ui/error-message';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/context/AuthContext';
import type { UserRole } from '../auth/types/auth';
import {
  Calendar,
  Clock,
  Stethoscope,
  Users,
  CheckCircle2,
  Search,
  FileText,
  Sparkles,
  ShieldCheck,
  ExternalLink,
  User,
  HeartPulse,
  Video,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { fetchApi } from '../../services/api';

interface DashboardStats {
  totalUsers: number;
  totalDoctors: number;
  approvedDoctors: number;
  pendingDoctors: number;
  appointmentsToday: number;
}

export const DashboardPage: React.FC = () => {
  const { user, token } = useAuth();
  const role: UserRole = user?.role || 'patient';

  const statsQuery = useQuery({
    queryKey: ['admin-stats', user?.id],
    queryFn: () => fetchApi<DashboardStats>('/admin/dashboard/stats', {
      headers: token ? { Authorization: 'Bearer ' + token } : undefined,
    }),
    enabled: role === 'admin', retry: false, gcTime: 0,
  });
  const stats = statsQuery.data;
  const loadingAdminData = statsQuery.isPending;
  return (
    <div className="space-y-8 py-6">
      {/* 1. Header Hero Banner - Theme-Aware */}
      <Card className="border-border bg-card shadow-xs">
        <CardContent className="p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                {role === 'admin' && (
                  <Badge variant="secondary" className="bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20">
                    <ShieldCheck className="h-3.5 w-3.5 mr-1" /> Panou Administrare
                  </Badge>
                )}
                {role === 'doctor' && (
                  <Badge variant="secondary" className="bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20">
                    <Stethoscope className="h-3.5 w-3.5 mr-1" /> Portal Medic
                  </Badge>
                )}
                {role === 'patient' && (
                  <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                    <HeartPulse className="h-3.5 w-3.5 mr-1" /> Portal Pacient
                  </Badge>
                )}
                <span className="text-xs text-muted-foreground font-medium">Cont Verificat</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                {role === 'admin' && 'Panou de Administrare MedConnect'}
                {role === 'doctor' && `Bun venit, Dr. ${user?.name || user?.email}!`}
                {role === 'patient' && `Bun venit, ${user?.name || user?.email}!`}
              </h1>

              <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
                {role === 'admin' &&
                  'Monitorizează activitatea platformei, gestionează cererile de licențiere ale medicilor și supraveghează programările pacienților.'}
                {role === 'doctor' &&
                  'Gestionează programul săptămânal de consultații, verifică programările pacienților și inițiază teleconsultații securizate.'}
                {role === 'patient' &&
                  'Găsește medicii potriviți, programează consultații fără suprapuneri și accesează asistentul inteligent de triaj medical.'}
              </p>
            </div>

            <div className="flex items-center gap-3 bg-muted/40 px-4 py-3 rounded-xl border border-border shrink-0">
              <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <User className="h-5 w-5" />
              </div>
              <div className="text-xs">
                <span className="text-muted-foreground block font-medium">Conectat ca</span>
                <span className="font-semibold text-foreground truncate max-w-[200px] block">
                  {user?.email}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ========================================================= */}
      {/* 2. ADMIN ROLE VIEW */}
      {/* ========================================================= */}
      {role === 'admin' && (
        <div className="space-y-8">
          {statsQuery.isError && <ErrorMessage>Indicatorii platformei nu au putut fi încărcați.</ErrorMessage>}
          {/* Key KPI Stats */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">Indicatori Platformă</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">Total Utilizatori</span>
                    <div className="text-2xl font-bold text-foreground mt-1">
                      {loadingAdminData ? '...' : statsQuery.isError ? '—' : stats?.totalUsers ?? 0}
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">Pacienți și medici</span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                    <Users className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">Medici Activi</span>
                    <div className="text-2xl font-bold text-foreground mt-1">
                      {loadingAdminData ? '...' : statsQuery.isError ? '—' : stats?.approvedDoctors ?? 0}
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">Cu profil aprobat</span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">Medici în Așteptare</span>
                    <div className="text-2xl font-bold text-foreground mt-1 flex items-center gap-2">
                      {loadingAdminData ? '...' : statsQuery.isError ? '—' : stats?.pendingDoctors ?? 0}
                      {(stats?.pendingDoctors ?? 0) > 0 && (
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                          Atenție
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">Necesită aprobare</span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                    <Clock className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-5 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">Programări Astăzi</span>
                    <div className="text-2xl font-bold text-foreground mt-1">
                      {loadingAdminData ? '...' : statsQuery.isError ? '—' : stats?.appointmentsToday ?? 0}
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-0.5 block">În cabinete & online</span>
                  </div>
                  <div className="h-10 w-10 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                    <Calendar className="h-5 w-5" />
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          <AdminDoctorsPanel />

          {/* Quick Shortcuts */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">Instrumente & Gestiune</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Link to="/search" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2">
                      <Search className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Director & Verificare Medici
                    </CardTitle>
                    <CardDescription>
                      Explorează toți medicii activi, filtrează după oraș și specialități medicale.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/appointments" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Toate Programările
                    </CardTitle>
                    <CardDescription>
                      Monitorizează consultațiile pacienților, starea programărilor și telemedicina.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <a
                href="http://localhost:4000/api/docs"
                target="_blank"
                rel="noreferrer"
                className="group"
              >
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center mb-2">
                      <ExternalLink className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors flex items-center gap-1.5">
                      Documentație API Swagger
                    </CardTitle>
                    <CardDescription>
                      Documentația interactivă OpenAPI pentru dezvoltatori și administratorul de sistem.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* 3. DOCTOR ROLE VIEW */}
      {/* ========================================================= */}
      {role === 'doctor' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">Acțiuni Rapide Medic</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Link to="/schedule/appointments" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Agenda Programărilor
                    </CardTitle>
                    <CardDescription>
                      Vezi pacienții programați, confirmă cererile și intră în videoconsultație.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/schedule" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                      <Clock className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Program de Lucru
                    </CardTitle>
                    <CardDescription>
                      Configurează intervalele orare și zilele săptămânale în care primești programări.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/search" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-2">
                      <Search className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Rețea & Specialități
                    </CardTitle>
                    <CardDescription>
                      Explorează lista medicilor și specialităților medicale disponibile în rețea.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/profile" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2">
                      <User className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Profil Medic & Tarife
                    </CardTitle>
                    <CardDescription>
                      Actualizează clinica, tariful de consultație, experiența și descrierea profesională.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </div>
          </div>

          {/* Telemedicine Guidance */}
          <Card className="p-6">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <Video className="h-5 w-5 text-primary" /> Ghid pentru Telemedicină & Consultații
              </CardTitle>
              <CardDescription>
                Cum funcționează telemedicina integrată în MedConnect.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-muted-foreground pt-2">
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">1. Cameră Unică Criptată</span>
                <p>Fiecare programare online generează o cameră video dedicată fără a necesita software suplimentar.</p>
              </div>
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">2. Notificări & Punctualitate</span>
                <p>Intră în apelul video cu 2 minute înainte de start pentru a verifica microfonul și camera web.</p>
              </div>
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">3. Notițe & Recomandări</span>
                <p>După încheierea consultației, poți atașa concluziile medicale direct în fișa programării.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ========================================================= */}
      {/* 4. PATIENT ROLE VIEW */}
      {/* ========================================================= */}
      {role === 'patient' && (
        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-foreground">Servicii Disponibile</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Link to="/search" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2">
                      <Search className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Caută un Medic
                    </CardTitle>
                    <CardDescription>
                      Filtrează după oraș, specialitate sau nume și alege un interval liber potrivit ție.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/appointments" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Programările Mele
                    </CardTitle>
                    <CardDescription>
                      Verifică detaliile consultației, linkul de telemedicină sau istoricul vizitelor tale.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/ai-triage" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-2">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Triaj Simptome AI
                    </CardTitle>
                    <CardDescription>
                      Descrie pe scurt simptomele și primește recomandări orientative de specialități medicale.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>

              <Link to="/profile" className="group">
                <Card className="h-full transition-all group-hover:border-primary group-hover:shadow-md">
                  <CardHeader>
                    <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mb-2">
                      <FileText className="h-5 w-5" />
                    </div>
                    <CardTitle className="group-hover:text-primary transition-colors">
                      Dosar & Date Medicale
                    </CardTitle>
                    <CardDescription>
                      Completează alergiile, bolile cronice și tratamentele curente pentru dosarul tău.
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </div>
          </div>

          {/* Patient Quick Guide */}
          <Card className="p-6">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-primary" /> Cum funcționează MedConnect
              </CardTitle>
              <CardDescription>
                Trei pași simpli pentru a ajunge la medicul potrivit.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-muted-foreground pt-2">
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">1. Alege Medicul & Data</span>
                <p>Selectează un medic specialist din orașul tău și alege un interval disponibil din calendar.</p>
              </div>
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">2. Confirmare Fără Suprapuneri</span>
                <p>Intervalul selectat este rezervat instantaneu în baza de date cu constrângeri stricte de timp.</p>
              </div>
              <div className="p-3 bg-muted/30 rounded-lg space-y-1">
                <span className="font-semibold text-foreground block">3. Cabinet sau Video Online</span>
                <p>Mergi la cabinet sau deschide apelul video direct din browser la ora programării.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
