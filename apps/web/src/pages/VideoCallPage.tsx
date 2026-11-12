import { FormEvent, useCallback, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Check, Copy, Video } from 'lucide-react';
import { CreateVideoTokenResponse, createVideoTokenRequestSchema } from '@medconnect/shared';
import { VideoCall } from '../components/video/VideoCall';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { getVideoToken } from '../services/video';

type CallLocationState = { credentials?: CreateVideoTokenResponse };

export function VideoCallPage() {
  const { roomName = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const routeCredentials = (location.state as CallLocationState | null)?.credentials;
  const [userName, setUserName] = useState(() => localStorage.getItem('medconnect-video-name') ?? '');
  const [credentials, setCredentials] = useState<CreateVideoTokenResponse | null>(routeCredentials ?? null);
  const [callError, setCallError] = useState('');
  const [left, setLeft] = useState(false);
  const [copied, setCopied] = useState(false);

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
  const onError = useCallback((message: string) => setCallError(message), []);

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
    <div className="container mx-auto max-w-5xl space-y-5 px-4 py-8 sm:py-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Video className="h-6 w-6 text-primary" /> Apel video</h1>
          <p className="mt-1 text-sm text-muted-foreground">Trimite linkul unei singure persoane pentru a intra în camera privată.</p>
        </div>
        <Button type="button" variant="outline" onClick={copyInvite} className="gap-2">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Link copiat' : 'Copiază linkul de invitație'}
        </Button>
      </div>

      {!credentials && !join.isPending && (
        <Card className="mx-auto max-w-lg">
          <CardHeader><CardTitle>Intră în apel</CardTitle><CardDescription>Introdu numele tău pentru a primi acces la cameră.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={submitName} className="space-y-3">
              <label htmlFor="join-name" className="block text-sm font-medium">Numele tău</label>
              <input id="join-name" autoComplete="name" maxLength={50} required value={userName} onChange={(event) => setUserName(event.target.value)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" placeholder="Ex. Ana Popescu" />
              <Button className="w-full" disabled={!userName.trim()} type="submit">Intră în apel</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {join.isPending && <p className="py-12 text-center text-muted-foreground">Se conectează...</p>}
      {callError && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{callError}</p>}
      {credentials && !left && !callError && <VideoCall roomUrl={credentials.roomUrl} token={credentials.token} onLeave={onLeave} onError={onError} />}
      {left && !callError && (
        <Card className="mx-auto max-w-lg text-center">
          <CardHeader><CardTitle>Ai părăsit apelul</CardTitle><CardDescription>Poți reveni în cameră oricând cât timp apelul este disponibil.</CardDescription></CardHeader>
          <CardContent className="flex justify-center gap-3">
            <Button onClick={() => join.mutate(userName)}>Reintră în apel</Button>
            <Button variant="outline" onClick={() => navigate('/')}>Înapoi acasă</Button>
          </CardContent>
        </Card>
      )}
      {callError && (
        <div className="flex justify-center gap-3">
          <Button onClick={() => { setCallError(''); join.mutate(userName); }} disabled={!userName.trim()}>Încearcă din nou</Button>
          <Button variant="outline" onClick={() => navigate('/')}>Înapoi acasă</Button>
        </div>
      )}
    </div>
  );
}
