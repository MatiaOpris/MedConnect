import { Module } from '@nestjs/common';
import { AiService } from './ai.service';
import { AiController } from './ai.controller';
import { LlmClient } from './llm.client';

@Module({
  controllers: [AiController],
  providers: [LlmClient, AiService],
  exports: [AiService],
})
export class AiModule {}
