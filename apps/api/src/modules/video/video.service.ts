import { Injectable, Logger } from '@nestjs/common';
import { VideoProvider } from './interfaces/video-provider.interface';
import { JitsiVideoProvider } from './providers/jitsi-video.provider';
import { DailyVideoProvider } from './providers/daily-video.provider';
import { VideoRoomCredentials } from '@medconnect/shared';

@Injectable()
export class VideoService {
  private readonly provider: VideoProvider;

  constructor(
    private jitsiProvider: JitsiVideoProvider,
    private dailyProvider: DailyVideoProvider,
  ) {
    const choice = process.env.VIDEO_PROVIDER?.toLowerCase();
    this.provider = choice === 'daily' ? this.dailyProvider : this.jitsiProvider;
  }

  async createRoom(roomName: string): Promise<VideoRoomCredentials> {
    return this.provider.createRoom(roomName);
  }

  async deleteRoom(roomName: string): Promise<void> {
    return this.provider.deleteRoom(roomName);
  }
}
