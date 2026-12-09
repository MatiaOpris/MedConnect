import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { VideoProvider } from '../interfaces/video-provider.interface';

const DAILY_API_BASE_URL = 'https://api.daily.co/v1';
const DEFAULT_EXPIRY_SECONDS = 2 * 60 * 60;

@Injectable()
export class DailyVideoProvider implements VideoProvider {
  private readonly apiKey: string;
  private readonly domain: string;

  constructor() {
    this.apiKey = process.env.DAILY_API_KEY?.trim() ?? '';
    this.domain = process.env.DAILY_DOMAIN?.trim() ?? '';
    // Nu aruncăm aici: lipsa configurării Daily nu trebuie să oprească pornirea întregului API.
  }

  async createRoom(opts: { name?: string; expiresInSeconds?: number } = {}) {
    const roomName = opts.name ?? `mc-${randomBytes(18).toString('base64url')}`;
    const expiresAt = new Date(Date.now() + (opts.expiresInSeconds ?? DEFAULT_EXPIRY_SECONDS) * 1000);
    const room = await this.request<DailyRoom>('/rooms', {
      method: 'POST',
      body: JSON.stringify({
        name: roomName,
        privacy: 'private',
        properties: {
          max_participants: 2,
          exp: Math.floor(expiresAt.getTime() / 1000),
          enable_prejoin_ui: true,
        },
      }),
    });

    return { roomName: room.name, roomUrl: room.url, expiresAt };
  }

  async getRoom(roomName: string) {
    try {
      const room = await this.request<DailyRoom>(`/rooms/${encodeURIComponent(roomName)}`);
      return { roomName: room.name, roomUrl: room.url };
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.NOT_FOUND) return null;
      throw error;
    }
  }

  async createJoinToken(opts: {
    roomName: string;
    userName: string;
    isOwner?: boolean;
    expiresInSeconds?: number;
  }) {
    const exp = Math.floor(Date.now() / 1000) + (opts.expiresInSeconds ?? DEFAULT_EXPIRY_SECONDS);
    const result = await this.request<{ token: string }>('/meeting-tokens', {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          room_name: opts.roomName,
          user_name: opts.userName,
          is_owner: opts.isOwner ?? false,
          exp,
        },
      }),
    });
    return { token: result.token };
  }

  private assertConfigured(): void {
    if (!this.apiKey || !this.domain) {
      throw new HttpException(
        'Videoconsultațiile nu sunt configurate: setați DAILY_API_KEY și DAILY_DOMAIN în apps/api/.env.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    this.assertConfigured();
    let response: Response;
    try {
      response = await fetch(`${DAILY_API_BASE_URL}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          ...init.headers,
        },
      });
    } catch {
      throw new HttpException('Serviciul video nu este disponibil momentan.', HttpStatus.BAD_GATEWAY);
    }

    if (!response.ok) {
      if (response.status === HttpStatus.NOT_FOUND) {
        throw new HttpException('Apelul nu mai este disponibil.', HttpStatus.NOT_FOUND);
      }
      throw new HttpException('Nu s-a putut comunica cu serviciul video. Încercați din nou.', HttpStatus.BAD_GATEWAY);
    }

    return (await response.json()) as T;
  }
}

interface DailyRoom {
  name: string;
  url: string;
}
