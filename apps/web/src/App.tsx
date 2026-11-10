import React from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { Header } from './components/common/Header';
import { GDPRConsentBanner } from './components/common/GDPRConsentBanner';
import { StartCallCard } from './components/video/StartCallCard';
import { VideoCallPage } from './pages/VideoCallPage';
import { Button } from './components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './components/ui/card';
import { Badge } from './components/ui/badge';
import { Search, Calendar, Video, Sparkles, Shield, UserCheck, Stethoscope } from 'lucide-react';

function HomePage() {
  return (
    <div className="container max-w-6xl mx-auto px-4 py-12 space-y-16">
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

      <StartCallCard />
    </div>
  );
}

function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="container max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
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
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <Header />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/call/:roomName" element={<VideoCallPage />} />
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
          </Routes>
        </main>
        <GDPRConsentBanner />
      </div>
    </BrowserRouter>
  );
}

export default App;
