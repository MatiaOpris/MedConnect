import React, { useState, useEffect } from 'react';
import { Button } from '../ui/button';
import { ShieldCheck } from 'lucide-react';

export function GDPRConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('medconnect-gdpr-consent');
    if (!consent) {
      setVisible(true);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('medconnect-gdpr-consent', 'accepted');
    setVisible(false);
  };

  const handleDismiss = () => {
    localStorage.setItem('medconnect-gdpr-consent', 'dismissed');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur border-t border-border p-4 shadow-lg">
      <div className="container max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-6 w-6 text-primary shrink-0 mt-0.5" />
          <p className="text-sm text-muted-foreground">
            MedConnect respectă confidențialitatea datelor dumneavoastră medicale și personale conform
            Regulamentului General privind Protecția Datelor (GDPR). Utilizăm cookie-uri esențiale pentru
            autentificare și securitate.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end relative z-10">
          <Button variant="outline" size="sm" onClick={handleDismiss}>
            Mai târziu
          </Button>
          <Button size="sm" onClick={handleAccept}>
            Sunt de acord
          </Button>
        </div>
      </div>
    </div>
  );
}
