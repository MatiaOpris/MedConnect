import { Controller, Post, Body } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { AiTriageInput, aiTriageSchema } from '@medconnect/shared';

@ApiTags('Inteligență Artificială')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('triage')
  @ApiOperation({ summary: 'Triaj inteligent simptome -> sugestie specialitate medicală' })
  async triage(@Body() body: AiTriageInput) {
    const validated = aiTriageSchema.parse(body);
    return this.aiService.triageSymptoms(validated);
  }

  @Post('summarize')
  @ApiOperation({ summary: 'Sumarizare automată consultație pe înțelesul pacientului' })
  async summarize(
    @Body() body: { diagnosis: string; recommendations: string },
  ) {
    return this.aiService.summarizeConsultation(body.diagnosis, body.recommendations);
  }
}
