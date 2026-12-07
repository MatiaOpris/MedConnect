import { BadRequestException, Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { aiTriageSchema, UserRole } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { summarizeConsultationSchema } from './ai.schema';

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
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Sumarizare automată consultație pe înțelesul pacientului (Medic)' })
  async summarize(@Body() body: unknown) {
    const result = summarizeConsultationSchema.safeParse(body);
    if (!result.success) {
      throw new BadRequestException(result.error.issues.map((issue) => issue.message));
    }
    return this.aiService.summarizeConsultation(result.data.diagnosis, result.data.recommendations);
  }
}
