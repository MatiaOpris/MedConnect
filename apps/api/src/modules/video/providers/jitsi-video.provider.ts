import { Injectable, Logger } from '@nestjs/common';
import { VideoProvider } from '../interfaces/video-provider.interface';
import { VideoRoomCredentials } from '@medconnect/shared';

@Injectable()
export class JitsiVideoProvider implements VideoProvider {
  private readonly logger = new Logger(JitsiVideoProvider.name);
  private readonly domain = process.env.JITSI_DOMAIN || 'meet.jit.si';

  async createRoom(roomName: string): Promise<VideoRoomCredentials> {
    const safeRoomName = roomName.replace(/[^a-zA-Z0-9-_]/g, '');
    const roomUrl = `https://${this.domain}/${safeRoomName}`;
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    this.logger.log(`Created Jitsi Video Room: ${roomUrl}`);
    return {
      roomName: safeRoomName,
      roomUrl,
      expiresAt,
    };
  }

  async deleteRoom(roomName: string): Promise<void> {
    this.logger.log(`Jitsi room ${roomName} expired/cleaned up.`);
  }
}
