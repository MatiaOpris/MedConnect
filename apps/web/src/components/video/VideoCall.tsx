import { useEffect, useRef } from 'react';
import DailyIframe, { DailyCall } from '@daily-co/daily-js';

type VideoCallProps = {
  roomUrl: string;
  token: string;
  onLeave?: () => void;
  onError?: (message: string) => void;
};

let frameCleanup: Promise<void> = Promise.resolve();

function describeDailyError(error: unknown): string | null {
  if (typeof error === 'string') return error.slice(0, 240);
  if (!error || typeof error !== 'object') return null;

  const details = error as { errorMsg?: unknown; message?: unknown; type?: unknown };
  const message = typeof details.errorMsg === 'string'
    ? details.errorMsg
    : typeof details.message === 'string'
      ? details.message
      : '';
  const type = typeof details.type === 'string' ? details.type : '';
  const description = [type, message].filter(Boolean).join(': ');
  return description ? description.slice(0, 240) : null;
}

export function VideoCall({ roomUrl, token, onLeave, onError }: VideoCallProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let frame: DailyCall | null = null;
    let disposed = false;

    void (async () => {
      await frameCleanup;
      if (disposed) return;
      try {
        frame = DailyIframe.createFrame(container, {
          showLeaveButton: true,
          showFullscreenButton: true,
          iframeStyle: { width: '100%', height: '100%', border: '0', borderRadius: '0.75rem' },
        });
        container.querySelector('iframe')?.setAttribute('title', 'Videoconsultație');
        frame.on('left-meeting', () => { if (!disposed) onLeave?.(); });
        frame.on('error', (event) => {
          if (!disposed) {
            const detail = describeDailyError(event);
            onError?.(detail
              ? `Conexiunea video a eșuat: ${detail}`
              : 'Conexiunea video a eșuat. Verifică permisiunile pentru cameră și microfon.');
          }
        });
        await frame.join({ url: roomUrl, token });
      } catch (error: unknown) {
        if (!disposed) {
          const detail = describeDailyError(error);
          onError?.(detail
            ? `Conexiunea video a eșuat: ${detail}`
            : 'Conexiunea video a eșuat. Verifică permisiunile pentru cameră și microfon.');
        }
      }
    })();

    return () => {
      disposed = true;
      if (frame) {
        const previousFrame = frame;
        frame = null;
        frameCleanup = frameCleanup.then(async () => { await previousFrame.destroy(); }).catch(() => undefined);
      }
    };
  }, [roomUrl, token, onLeave, onError]);

  return <div ref={containerRef} className="h-[65svh] min-h-[360px] w-full overflow-hidden rounded-xl bg-muted sm:aspect-video sm:h-auto sm:min-h-[420px]" />;
}
