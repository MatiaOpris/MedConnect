import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AiTriageInput } from '@medconnect/shared';

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly disclaimer =
    'Aceasta este o sugestie orientativă generată de un model AI, nu reprezintă un diagnostic medical sau o rețetă. Vă rugăm să consultați un medic calificat.';

  constructor(private prisma: PrismaService) {}

  async triageSymptoms(input: AiTriageInput) {
    // 1. Fetch available specialties for context
    const specialties = await this.prisma.specialty.findMany({ select: { id: true, name: true } });
    const specialtyNames = specialties.map((s) => s.name).join(', ');

    // 2. Anonymized prompt - contains strictly symptoms without PII
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- schelet pentru apelul LLM, încă nefolosit
    const systemPrompt = `Ești un asistent medical virtual de orientare pentru triaj.
Răspunde DOAR cu specialitatea medicală cea mai potrivită dintre: ${specialtyNames}.
Adaugă o scurtă justificare de 2 fraze. Nu pune diagnostice sigure.`;

    // Mock fallback / LLM call scaffold
    this.logger.log(`Performing AI triage for symptoms: "${input.symptomsDescription.slice(0, 50)}..."`);

    // Rule-based heuristic fallback if AI API key is not configured
    let suggestedSpecialty = specialties[0]?.name || 'Medicină Generală';
    const lower = input.symptomsDescription.toLowerCase();

    if (lower.includes('inim') || lower.includes('palpit') || lower.includes('tensiun') || lower.includes('piept')) {
      suggestedSpecialty = 'Cardiologie';
    } else if (lower.includes('piele') || lower.includes('erupt') || lower.includes('alunit') || lower.includes('mancarim')) {
      suggestedSpecialty = 'Dermatologie';
    } else if (lower.includes('cap') || lower.includes('ametel') || lower.includes('migren') || lower.includes('amort')) {
      suggestedSpecialty = 'Neurologie';
    } else if (lower.includes('ochi') || lower.includes('vedere') || lower.includes('lacrim')) {
      suggestedSpecialty = 'Oftalmologie';
    } else if (lower.includes('os') || lower.includes('articulat') || lower.includes('genunchi') || lower.includes('fractur')) {
      suggestedSpecialty = 'Ortopedie';
    }

    const matchedSpecialty = specialties.find((s) => s.name === suggestedSpecialty);

    return {
      suggestedSpecialty: {
        id: matchedSpecialty?.id,
        name: suggestedSpecialty,
      },
      reasoning: `Pe baza simptomelor descrise, vă recomandăm o primă evaluare la specialitatea ${suggestedSpecialty}.`,
      disclaimer: this.disclaimer,
    };
  }

  async summarizeConsultation(diagnosis: string, recommendations: string) {
    // Generates plain language patient summary
    return {
      summary: `Pe scurt: Medicul a identificat că aveți ${diagnosis}. Pentru a vă simți mai bine, a recomandat: ${recommendations}. Urmați cu atenție indicațiile și reveniți la control dacă simptomele persistă.`,
      disclaimer: this.disclaimer,
    };
  }
}
