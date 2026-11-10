import { Injectable, Logger } from '@nestjs/common';
import { VideoProvider } from '../interfaces/video-provider.interface';
import { VideoRoomCredentials } from '@medconnect/shared';

@Injectable()
export class DailyVideoProvider implements VideoProvider {
  private readonly logger = new Logger(DailyVideoProvider.name);
  private readonly apiKey = process.env.DAILY_API_KEY;

  async createRoom(roomName: string): Promise<VideoRoomCredentials> {
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    // Daily.co REST API call (falls back to mock if API key is not yet configured)
    if (!this.apiKey) {
      this.logger.warn('DAILY_API_KEY not configured. Falling back to local/test room URL.');
      return {
        roomName,
        roomUrl: `https://medconnect.daily.co/${roomName}`,
        expiresAt,
      };
    }

    try {
      const response = await fetch('https://api.daily.co/v1/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          name: roomName,
          properties: {
            exp: Math.floor(Date.now() / 1000) + 7200,
            enable_chat: true,
          },
        }),
      });

      const data = (await response.json()) as { name: string; url: string };
      return {
        roomName: data.name,
        roomUrl: data.url,
        expiresAt,
      };
    } catch (error) {
      this.logger.error('Failed to create Daily.co room, falling back', error);
      return {
        roomName,
        roomUrl: `https://medconnect.daily.co/${roomName}`,
        expiresAt,
      };
    }
  }

  async deleteRoom(roomName: string): Promise<void> {
    if (!this.apiKey) return;
    try {
      await fetch(`https://api.daily.co/v1/rooms/${roomName}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });
    } catch (e) {
      this.logger.warn(`Could not delete Daily room ${roomName}`, e);
    }
  }
}
