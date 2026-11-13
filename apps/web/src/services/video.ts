import {
  CreateVideoRoomResponse,
  CreateVideoTokenRequest,
  CreateVideoTokenResponse,
  createVideoRoomResponseSchema,
  createVideoTokenRequestSchema,
  createVideoTokenResponseSchema,
} from '@medconnect/shared';
import { fetchApi } from './api';

export async function createVideoRoom(): Promise<CreateVideoRoomResponse> {
  const response = await fetchApi<unknown>('/video/rooms', { method: 'POST' });
  return createVideoRoomResponseSchema.parse(response);
}

export async function getVideoToken(roomName: string, userName: string): Promise<CreateVideoTokenResponse> {
  const request: CreateVideoTokenRequest = createVideoTokenRequestSchema.parse({ userName });
  const response = await fetchApi<unknown>(`/video/rooms/${encodeURIComponent(roomName)}/token`, {
    method: 'POST',
    body: JSON.stringify(request),
  });
  return createVideoTokenResponseSchema.parse(response);
}

/**
 * Deschide o fereastră nouă (popup dedicat) pentru apelul video al programării,
 * păstrând fila curentă a aplicației neschimbată.
 */
export function openCallWindow(url: string, event?: { preventDefault?: () => void }) {
  if (typeof window === 'undefined') return null;

  // Calculăm dimensiuni generoase și centrate pe ecranul utilizatorului
  const screenWidth = window.screen?.availWidth || 1920;
  const screenHeight = window.screen?.availHeight || 1080;
  const width = Math.min(1280, screenWidth - 60);
  const height = Math.min(800, screenHeight - 60);
  const left = Math.max(0, Math.round((screenWidth - width) / 2));
  const top = Math.max(0, Math.round((screenHeight - height) / 2));

  // popup=yes indică browserelor moderne deschiderea unei ferestre dedicate de sine stătătoare, nu a unui tab
  const features = `popup=yes,width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,location=no,status=no,scrollbars=yes,resizable=yes`;
  const win = window.open('', '_blank', features);

  if (win) {
    event?.preventDefault?.();
    win.opener = null;
    win.location.replace(url);
    win.focus();
    return win;
  }
  return null;
}
