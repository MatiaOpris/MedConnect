import { Injectable } from '@nestjs/common';
import { VideoProvider } from './interfaces/video-provider.interface';
import { JitsiVideoProvider } from './providers/jitsi-video.provider';
import { DailyVideoProvider } from './providers/daily-video.provider';
import { VideoRoomCredentials } from '@medconnect/shared';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CreateVideoRoomResponse, CreateVideoTokenResponse } from '@medconnect/shared';
import { VIDEO_PROVIDER, VideoProvider } from './interfaces/video-provider.interface';

@Injectable()
export class VideoService {
  constructor(@Inject(VIDEO_PROVIDER) private readonly provider: VideoProvider) {}

  async createRoom(name?: string): Promise<CreateVideoRoomResponse> {
    const room = await this.provider.createRoom(name ? { name } : undefined);
    return { ...room, expiresAt: room.expiresAt.toISOString() };
  }

  async createJoinToken(roomName: string, userName: string): Promise<CreateVideoTokenResponse> {
    const room = await this.provider.getRoom(roomName);
    if (!room) throw new NotFoundException('Apelul nu mai este disponibil.');

    const { token } = await this.provider.createJoinToken({ roomName, userName });
    return { ...room, token };
  }
}
