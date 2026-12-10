import { BadRequestException, Controller, Post, Body, HttpCode, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { aiTriageSchema, aiSummarizeSchema, UserRole } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { parseBody } from '../../common/validation/parse-body';

@ApiTags('Inteligență Artificială')
@Controller('ai')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('triage')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Triaj inteligent simptome -> sugestie specialitate medicală (Pacient)' })
  async triage(@Body() body: unknown) {
    const result = aiTriageSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => issue.message));
    }
    return this.aiService.triageSymptoms(result.data);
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
