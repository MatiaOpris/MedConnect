import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { AppLayout } from './components/common/AppLayout';
import { Button } from './components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Search, Calendar, Video, Sparkles } from 'lucide-react';
import { AuthProvider } from './features/auth/context/AuthContext';
import { LoginPage } from './features/auth/pages/LoginPage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { RoleViewPage } from './features/dashboard/RoleViewPage';

function HomePage() {
  return (
    <div className="py-12 space-y-16">
      {/* Hero section */}
      <section className="text-center space-y-6 max-w-3xl mx-auto">
        <Badge variant="secondary" className="px-3 py-1 text-sm font-medium">
          🚀 Sănătatea ta, la un click distanță
        </Badge>
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-foreground">
          Conectăm pacienții cu medicii potriviți, <span className="text-primary">online</span> și la cabinet.
        </h1>
        <p className="text-lg text-muted-foreground">
          Programează consultații rapide, participă la videoconsultații securizate și beneficiază de triaj
          inteligent asistat de AI.
        </p>
        <div className="flex flex-wrap justify-center gap-4 pt-4">
          <Link to="/search">
            <Button size="lg" className="gap-2">
              <Search className="h-4 w-4" />
              Caută un medic
            </Button>
          </Link>
          <Link to="/ai-triage">
            <Button size="lg" variant="outline" className="gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Triaj simptome cu AI
            </Button>
          </Link>
        </div>
      </section>

      {/* Feature cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-2">
              <Calendar className="h-5 w-5" />
            </div>
            <CardTitle>Programări Fără Suprapuneri</CardTitle>
            <CardDescription>
              Disponibilitate în timp real a medicilor și confirmare automată garantată direct în baza de date.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-2">
              <Video className="h-5 w-5" />
            </div>
            <CardTitle>Telemedicină Integrată</CardTitle>
            <CardDescription>
              Videoconsultații de înaltă calitate direct în aplicație, securizate cu cameră unică per programare.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary mb-2">
              <Sparkles className="h-5 w-5" />
            </div>
            <CardTitle>Triaj & Rezumat AI</CardTitle>
            <CardDescription>
              Algoritmul de triaj îți recomandă specialitatea potrivită, iar rezumatul consultației este explicat pe înțelesul tău.
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}

function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="max-w-4xl mx-auto py-16 text-center space-y-4">
      <h2 className="text-3xl font-bold text-foreground">{title}</h2>
      <p className="text-muted-foreground">{description}</p>
      <Link to="/">
        <Button variant="outline">Înapoi la pagina principală</Button>
      </Link>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/login"
              element={
                <PlaceholderPage
                  title="Autentificare"
                  description="Ecranul de login conform Issue #4 (JWT în cookie httpOnly, roluri: pacient, medic, admin)."
                />
              }
            />
            <Route
              path="/register"
              element={
                <PlaceholderPage
                  title="Înregistrare"
                  description="Ecranul de înregistrare conform Issue #4 & #80 (consimțământ GDPR, formular pacient sau medic)."
                />
              }
            />
            <Route
              path="/search"
              element={
                <PlaceholderPage
                  title="Căutare Medici"
                  description="Ecranul de căutare conform Issue #12 & #13 (filtrare după specialitate, nume sau oraș)."
                />
              }
            />
            <Route
              path="/appointments"
              element={
                <PlaceholderPage
                  title="Programările Mele"
                  description="Istoricul programărilor conform Issue #24 (viitoare/trecute, cu recomandările medicului)."
                />
              }
            />
            <Route
              path="/ai-triage"
              element={
                <PlaceholderPage
                  title="Triaj Asistat de AI"
                  description="Endpoint & UI de triaj inteligent conform Issue #27 (disclaimer orientativ, fără date medicale PII)."
                />
              }
            />
            <Route
              path="/admin"
              element={
                <PlaceholderPage
                  title="Panou Administrator"
                  description="Aprobare/suspendare medici și gestionare specialități conform Issue #10 & #15."
                />
              }
            />
        </Route>
      </Routes>
    </BrowserRouter>
    <AuthProvider>
      <BrowserRouter>
        <div className="min-h-screen flex flex-col bg-background text-foreground">
          <Header />
          <main className="flex-1">
            <Routes>
              {/* Home & General */}
              <Route path="/" element={<HomePage />} />

              {/* Authentication Routes (Sprint 1 - Issue #4) */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* User Dashboard & Navigation (Sprint 1 - Issue #78) */}
              <Route path="/dashboard" element={<DashboardPage />} />

              {/* Patient routes */}
              <Route
                path="/appointments"
                element={
                  <RoleViewPage
                    title="My Appointments"
                    subtitle="Schedule and view past or upcoming medical consultations"
                    role="patient"
                    actionLabel="Book Appointment"
                  />
                }
              />
              <Route
                path="/records"
                element={
                  <RoleViewPage
                    title="Medical Records"
                    subtitle="Lab results, medical certificates, and diagnostic history"
                    role="patient"
                  />
                }
              />
              <Route
                path="/prescriptions"
                element={
                  <RoleViewPage
                    title="Prescriptions"
                    subtitle="Active and completed prescriptions prescribed by your physicians"
                    role="patient"
                  />
                }
              />

              {/* Doctor routes */}
              <Route
                path="/patients"
                element={
                  <RoleViewPage
                    title="Patients Directory"
                    subtitle="Assigned patient roster, medical charts, and consult notes"
                    role="doctor"
                    actionLabel="New Patient Record"
                  />
                }
              />
              <Route
                path="/schedule"
                element={
                  <RoleViewPage
                    title="Daily Schedule"
                    subtitle="Shift times, consultation slots, and patient arrivals"
                    role="doctor"
                  />
                }
              />
              <Route
                path="/consultations"
                element={
                  <RoleViewPage
                    title="Consultation Orders"
                    subtitle="Active consultation notes, diagnostics, and prescriptions"
                    role="doctor"
                  />
                }
              />

              {/* Admin routes */}
              <Route
                path="/admin/users"
                element={
                  <RoleViewPage
                    title="User Management"
                    subtitle="Manage accounts and permissions for doctors, staff, and patients"
                    role="admin"
                    actionLabel="Add New User"
                  />
                }
              />
              <Route
                path="/admin/departments"
                element={
                  <RoleViewPage
                    title="Clinics & Departments"
                    subtitle="Manage hospital wards, clinic branches, and medical facilities"
                    role="admin"
                  />
                }
              />
              <Route
                path="/admin/analytics"
                element={
                  <RoleViewPage
                    title="System Analytics"
                    subtitle="Platform telemetry, patient throughput, and system health"
                    role="admin"
                  />
                }
              />

              {/* Other modules (Matia placeholders) */}
              <Route
                path="/search"
                element={
                  <PlaceholderPage
                    title="Căutare Medici"
                    description="Ecranul de căutare conform Issue #12 & #13 (filtrare după specialitate, nume sau oraș)."
                  />
                }
              />
              <Route
                path="/ai-triage"
                element={
                  <PlaceholderPage
                    title="Triaj Asistat de AI"
                    description="Endpoint & UI de triaj inteligent conform Issue #27 (disclaimer orientativ, fără date medicale PII)."
                  />
                }
              />
              <Route
                path="/admin"
                element={
                  <PlaceholderPage
                    title="Panou Administrator"
                    description="Aprobare/suspendare medici și gestionare specialități conform Issue #10 & #15."
                  />
                }
              />
            </Routes>
          </main>
          <GDPRConsentBanner />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
