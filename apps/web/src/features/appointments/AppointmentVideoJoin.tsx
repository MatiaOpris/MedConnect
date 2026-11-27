import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { VIDEO_EARLY_JOIN_MINUTES } from '@medconnect/shared';
import { VideoCall } from '@/components/video/VideoCall';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { getAppointmentVideoToken, videoAvailability, type AppointmentVideoDetails } from './appointmentVideo';
import { openCallWindow } from '@/services/video';

const unavailableMessages = {
  pending: `Poți intra în videoconsultație cu ${VIDEO_EARLY_JOIN_MINUTES} minute înainte de ora programării, după confirmare.`,
  early: `Poți intra în videoconsultație cu ${VIDEO_EARLY_JOIN_MINUTES} minute înainte de ora programării.`,
  'missing-room': 'Camera de videoconsultație nu este disponibilă momentan.',
};

export function AppointmentVideoJoin({ appointment, now, token, desktopPopup = false }: {
  appointment: AppointmentVideoDetails;
  now: number;
  token: string | null;
  desktopPopup?: boolean;
}) {
  const [callError, setCallError] = useState<string | null>(null);
  const join = useMutation({ mutationFn: () => getAppointmentVideoToken(appointment.id, token), gcTime: 0 });
  const { reset } = join;
  const leave = useCallback(() => reset(), [reset]);
  const availability = videoAvailability(appointment, now);
  const available = availability === 'available';
  const message = availability === 'pending' || availability === 'early' || availability === 'missing-room'
    ? unavailableMessages[availability]
    : undefined;

  function enter() {
    if (videoAvailability(appointment, Date.now()) !== 'available') return;
    if (window.isSecureContext === false) {
      setCallError('Deschide aplicația prin HTTPS pentru a folosi camera și microfonul.');
      return;
    }
    setCallError(null);
    join.mutate();
  }

  if (join.data && !callError) {
    return (
      <div className="min-w-0 space-y-3">
        <VideoCall roomUrl={join.data.roomUrl} token={join.data.token} onLeave={leave} onError={setCallError} />
        <Button variant="outline" onClick={leave} className="min-h-11 w-full sm:w-auto">Ieși din apel</Button>
      </div>
    );
  }

  if (!available && !message) return null;

  if (available && desktopPopup && window.matchMedia?.('(pointer: fine)').matches) {
    const path = `/appointments/${encodeURIComponent(appointment.id)}/video`;
    return (
      <Button asChild className="min-h-11 w-full whitespace-normal sm:w-auto">
        <a href={path} target="_blank" rel="noopener noreferrer" onClick={(event) => openCallWindow(path, event)}>
          Intră în videoconsultație
        </a>
      </Button>
    );
  }

  return (
    <div className="space-y-2">
      <Button onClick={enter} disabled={!available || join.isPending} className="min-h-11 w-full whitespace-normal sm:w-auto">
        {join.isPending ? 'Se pregătește videoconsultația…' : 'Intră în videoconsultație'}
      </Button>
      {message && <p className="text-sm text-muted-foreground">{message}</p>}
      <ErrorMessage>{callError ?? join.error?.message}</ErrorMessage>
    </div>
  );
}
