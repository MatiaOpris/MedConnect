import { FormEvent, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Video } from 'lucide-react';
import { createVideoRoom, getVideoToken, openCallWindow } from '../../services/video';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

export function StartCallCard() {
  const navigate = useNavigate();
  const [userName, setUserName] = useState(() => {
    try {
      return localStorage.getItem('medconnect-video-name')?.trim() || 'Utilizator MedConnect';
    } catch {
      return 'Utilizator MedConnect';
    }
  });
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const startCall = useMutation({
    mutationFn: async () => {
      const room = await createVideoRoom();
      const credentials = await getVideoToken(room.roomName, userName.trim());
      return credentials;
    },
    onSuccess: (credentials) => {
      localStorage.setItem('medconnect-video-name', userName.trim());
      const path = `/call/${encodeURIComponent(credentials.roomName)}`;
      const opened = openCallWindow(path);
      if (!opened) {
        navigate(path, { state: { credentials } });
      }
    },
    onError: (cause: Error) => setError(cause.message || 'Camera nu a putut fi creată.'),
  });

  const joinCall = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userName.trim() || !roomCode.trim()) return;
    localStorage.setItem('medconnect-video-name', userName.trim());
    const path = `/call/${encodeURIComponent(roomCode.trim())}`;
    const opened = openCallWindow(path);
    if (!opened) {
      navigate(path);
    }
  };

  return (
    <section className="max-w-3xl mx-auto w-full">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary"><Video className="h-5 w-5" /></div>
            <div className="space-y-1"><CardTitle>Testează un apel video</CardTitle><CardDescription>Pornește un apel privat și invită o altă persoană în cameră.</CardDescription></div>
            <Badge variant="secondary" className="ml-auto">Demo</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={(event) => { event.preventDefault(); setError(''); startCall.mutate(); }} className="space-y-3">
            <label className="block text-sm font-medium" htmlFor="video-name">Numele tău</label>
            <input id="video-name" autoComplete="name" maxLength={50} required value={userName} onChange={(event) => setUserName(event.target.value)} placeholder="Ex. Ana Popescu" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <Button type="submit" disabled={!userName.trim() || startCall.isPending} className="w-full sm:w-auto">
              {startCall.isPending ? 'Se pregătește apelul...' : 'Pornește un apel de test'}
            </Button>
          </form>
          <div className="border-t pt-4">
            <p className="mb-3 text-sm font-medium">Intră într-un apel</p>
            <form onSubmit={joinCall} className="flex flex-col gap-3 sm:flex-row">
              <input aria-label="Codul camerei" required value={roomCode} onChange={(event) => setRoomCode(event.target.value)} placeholder="Codul camerei" className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              <Button type="submit" variant="outline" disabled={!userName.trim() || !roomCode.trim()}>Intră în apel</Button>
            </form>
            <p className="mt-2 text-xs text-muted-foreground">Folosește numele de mai sus sau deschide linkul de invitație direct.</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>
    </section>
  );
}
