import { useCallback, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { VideoCall } from '@/components/video/VideoCall';
import { Button } from '@/components/ui/button';
import { ErrorMessage } from '@/components/ui/error-message';
import { getAppointmentVideoToken, videoAvailability, type AppointmentVideoDetails } from './appointmentVideo';

const unavailableMessages = {
  pending: 'Poți intra în videoconsultație la ora programării, după confirmare.',
  early: 'Poți intra în videoconsultație la ora programării.',
  'missing-room': 'Camera de videoconsultație nu este disponibilă momentan.',
};

export function AppointmentVideoJoin({ appointment, now, token }: {
  appointment: AppointmentVideoDetails;
  now: number;
  token: string | null;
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
