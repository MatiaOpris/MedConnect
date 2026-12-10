import { Outlet } from 'react-router-dom';
import { GDPRConsentBanner } from './GDPRConsentBanner';
import { Header } from './Header';

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24">
        <Outlet />
      </main>
      <GDPRConsentBanner />
    </div>
  );
}
