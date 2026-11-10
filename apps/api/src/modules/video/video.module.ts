import { Module } from '@nestjs/common';
import { VideoService } from './video.service';
import { VideoController } from './video.controller';
import { DailyVideoProvider } from './providers/daily-video.provider';
import { VIDEO_PROVIDER } from './interfaces/video-provider.interface';

@Module({
  controllers: [VideoController],
  providers: [DailyVideoProvider, VideoService, { provide: VIDEO_PROVIDER, useExisting: DailyVideoProvider }],
  exports: [VideoService],
})
export class VideoModule {}
