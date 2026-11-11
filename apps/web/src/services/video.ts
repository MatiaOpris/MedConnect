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
