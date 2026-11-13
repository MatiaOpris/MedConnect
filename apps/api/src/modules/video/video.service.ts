import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CreateVideoRoomResponse, CreateVideoTokenResponse } from '@medconnect/shared';
import { VIDEO_PROVIDER, VideoProvider } from './interfaces/video-provider.interface';

@Injectable()
export class VideoService {
  constructor(@Inject(VIDEO_PROVIDER) private readonly provider: VideoProvider) {}

  async createRoom(name?: string, endsAt?: Date): Promise<CreateVideoRoomResponse> {
    const expiresInSeconds = endsAt ? Math.max(1, Math.ceil((endsAt.getTime() - Date.now()) / 1000)) : undefined;
    const room = await this.provider.createRoom(name ? { name, ...(expiresInSeconds ? { expiresInSeconds } : {}) } : undefined);
    return { ...room, expiresAt: room.expiresAt.toISOString() };
  }

  async createJoinToken(roomName: string, userName: string, endsAt?: Date): Promise<CreateVideoTokenResponse> {
    let room = await this.provider.getRoom(roomName);
    if (!room && endsAt && endsAt.getTime() > Date.now()) {
      try {
        // A room created under the old default expiry may have expired before its scheduled visit.
        const created = await this.createRoom(roomName, endsAt);
        room = { roomName: created.roomName, roomUrl: created.roomUrl };
      } catch (error) {
        // The other participant may have recreated the same room concurrently.
        room = await this.provider.getRoom(roomName);
        if (!room) throw error;
      }
    }
    if (!room) throw new NotFoundException('Apelul nu mai este disponibil.');

    const expiresInSeconds = endsAt ? Math.floor((endsAt.getTime() - Date.now()) / 1000) : undefined;
    if (expiresInSeconds !== undefined && expiresInSeconds <= 0) {
      throw new ForbiddenException('Intervalul programării s-a încheiat.');
    }
    const { token } = await this.provider.createJoinToken({ roomName, userName, ...(expiresInSeconds ? { expiresInSeconds } : {}) });
    return { ...room, token };
  }
}
