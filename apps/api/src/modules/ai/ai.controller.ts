import { Controller, Post, Body, HttpCode, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { AiTriageInput, aiTriageSchema, aiSummarizeSchema, UserRole } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';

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
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DOCTOR, UserRole.PATIENT)
  @ApiOperation({ summary: 'Rezumat al consultației pe înțelesul pacientului, legat de o programare (medic sau pacient)' })
  async summarize(@CurrentUser('id') userId: string, @Body() body: unknown) {
    const validated = parseBody(aiSummarizeSchema, body);
    return this.aiService.summarizeForAppointment(userId, validated);
  }
}
