import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Activity, Check, Copy, Video, X } from 'lucide-react';
import { CreateVideoTokenResponse, createVideoTokenRequestSchema } from '@medconnect/shared';
import { VideoCall } from '../components/video/VideoCall';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { getVideoToken } from '../services/video';
import { useAuth } from '../features/auth/context/AuthContext';

type CallLocationState = { credentials?: CreateVideoTokenResponse };

export function VideoCallPage() {
  const { roomName = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const routeCredentials = (location.state as CallLocationState | null)?.credentials;

  const [userName, setUserName] = useState(() => {
    const saved = localStorage.getItem('medconnect-video-name');
    if (saved) return saved;
    if (user?.name) return user.name;
    return '';
  });
  const [credentials, setCredentials] = useState<CreateVideoTokenResponse | null>(routeCredentials ?? null);
  const [callError, setCallError] = useState('');
  const [left, setLeft] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = 'MedConnect · Videoconsultație';
  }, []);

  const join = useMutation({
    mutationFn: (name: string) => getVideoToken(roomName, name),
    onSuccess: (result) => {
      setCredentials(result);
      setLeft(false);
      setCallError('');
      localStorage.setItem('medconnect-video-name', userName.trim());
    },
    onError: (error: Error) => setCallError(error.message || 'Apelul nu mai este disponibil.'),
  });

  const onLeave = useCallback(() => {
    navigate('/');
  }, [navigate]);
    setLeft(true);
  }, []);

  const onError = useCallback((message: string) => setCallError(message), []);

  const handleClose = () => {
    if (typeof window !== 'undefined') {
      window.close();
      // Dacă browserul a blocat window.close() (ex. tab principal), navigăm spre pagina principală
      setTimeout(() => {
        navigate('/');
      }, 200);
    }
  };

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = createVideoTokenRequestSchema.safeParse({ userName });
    if (!parsed.success) {
      setCallError(parsed.error.issues[0]?.message ?? 'Introdu numele tău pentru a continua.');
      return;
    }
    setUserName(parsed.data.userName);
    join.mutate(parsed.data.userName);
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/call/${encodeURIComponent(roomName)}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCallError('Linkul nu a putut fi copiat. Copiază adresa din bara browserului.');
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Header dedicat pentru fereastra popup a apelului video */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-bold text-lg tracking-tight text-primary">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Activity className="h-4 w-4" />
            </div>
            <span>MedConnect</span>
            <Badge variant="secondary" className="hidden text-xs font-normal sm:inline-flex">
              Videoconsultație securizată
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={copyInvite}
              className="gap-1.5 text-xs sm:text-sm"
              title="Copiază linkul de invitație"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Link copiat' : 'Copiază linkul'}</span>
            </Button>
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              title="Închide fereastra"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Închide</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Corpul apelului video */}
      <main className="container mx-auto flex max-w-5xl flex-1 flex-col px-4 py-4 sm:py-6 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
              <Video className="h-5 w-5 text-primary sm:h-6 sm:w-6" /> Apel video
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
              Camera este securizată și dedicată acestei consultații medicale.
            </p>
          </div>
        </div>

        {!credentials && !join.isPending && (
          <Card className="mx-auto my-auto max-w-lg w-full">
            <CardHeader>
              <CardTitle>Intră în apel</CardTitle>
              <CardDescription>Introdu numele tău pentru a primi acces la cameră.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitName} className="space-y-3">
                <label htmlFor="join-name" className="block text-sm font-medium">Numele tău</label>
                <input
                  id="join-name"
                  autoComplete="name"
                  maxLength={50}
                  required
                  value={userName}
                  onChange={(event) => setUserName(event.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  placeholder="Ex. Ana Popescu"
                />
                <Button className="w-full" disabled={!userName.trim()} type="submit">
                  Intră în apel
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {join.isPending && (
          <div className="my-auto py-12 text-center text-muted-foreground">
            <p className="animate-pulse">Se conectează la camera video...</p>
          </div>
        )}

        {callError && (
          <div className="space-y-4">
            <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {callError}
            </p>
            <div className="flex justify-center gap-3">
              <Button onClick={() => { setCallError(''); join.mutate(userName); }} disabled={!userName.trim()}>
                Încearcă din nou
              </Button>
              <Button variant="outline" onClick={handleClose}>
                Închide fereastra
              </Button>
            </div>
          </div>
        )}

        {credentials && !left && !callError && (
          <div className="flex-1 flex flex-col justify-center">
            <VideoCall
              roomUrl={credentials.roomUrl}
              token={credentials.token}
              onLeave={onLeave}
              onError={onError}
            />
          </div>
        )}

        {left && !callError && (
          <Card className="mx-auto my-auto max-w-lg w-full text-center">
            <CardHeader>
              <CardTitle>Ai părăsit apelul video</CardTitle>
              <CardDescription>Poți reveni în cameră oricând cât timp programarea este activă.</CardDescription>
            </CardHeader>
            <CardContent className="flex justify-center gap-3">
              <Button onClick={() => join.mutate(userName)}>Reintră în apel</Button>
              <Button variant="outline" onClick={handleClose}>Închide fereastra</Button>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
