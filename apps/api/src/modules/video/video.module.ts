import { Module } from '@nestjs/common';
import { VideoService } from './video.service';
import { JitsiVideoProvider } from './providers/jitsi-video.provider';
import { DailyVideoProvider } from './providers/daily-video.provider';

@Module({
  providers: [JitsiVideoProvider, DailyVideoProvider, VideoService],
  exports: [VideoService],
})
export class VideoModule {}
