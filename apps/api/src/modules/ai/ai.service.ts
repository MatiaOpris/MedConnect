import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { AI_DISCLAIMER, AiSummarizeInput, AiTriageInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';
import { LlmClient } from './llm.client';
import { sanitizePii } from './pii-sanitizer';
import { buildSummarizePrompts } from './prompts/summarize.prompt';
import { buildTriagePrompts } from './prompts/triage.prompt';

interface SpecialtyRecord {
  id: string;
  name: string;
}

interface ParsedTriageResponse {
  specialty: string;
  reasoning: string;
}

const MAX_SUMMARY_LENGTH = 2000;
const MAX_REASONING_LENGTH = 1000;

const HEURISTIC_RULES: Array<{ specialty: string; patterns: RegExp[] }> = [
  {
    specialty: 'Cardiologie',
    patterns: [/\binim/, /\bpalpit/, /\btensiun/, /\bpiept/, /\bpuls\b/, /\bcardiac/, /\btahicard/, /\btorac/],
  },
  {
    specialty: 'Dermatologie',
    patterns: [/\bpiele/, /\berupt/, /\balunit/, /\bmancarim/, /\bacnee/, /\beczem/, /\burticar/, /\bpsoriaz/, /\bdermat/],
  },
  {
    specialty: 'Neurologie',
    patterns: [/\bcap\b/, /\bametel/, /\bmigren/, /\bamort/, /\bconvuls/, /\bvertij/, /\btremor/, /\bneurol/],
  },
  {
    specialty: 'Oftalmologie',
    patterns: [/\bochi/, /\bvedere/, /\blacrim/, /\bconjunctiv/, /\bmiop/, /\bdioptr/, /\boftalm/],
  },
  {
    specialty: 'Ortopedie',
    patterns: [/\bos\b/, /\boase/, /\barticulat/, /\bgenunchi/, /\bfractur/, /\bspate/, /\bcoloan/, /\bentors/, /\bligament/, /\bortoped/, /\bglezna/],
  },
  {
    specialty: 'Psihiatrie',
    patterns: [/\banxiet/, /\bdepres/, /\binsomn/, /\bpanic/, /\bstres/, /\bpsih/],
  },
  {
    specialty: 'Pediatrie',
    patterns: [/\bcopil/, /\bbebelus/, /\bsugar\b/, /\bpediatr/],
  },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMarkdownFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json|text|markdown)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function truncateText(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

function parseTriageJson(rawText: string): ParsedTriageResponse | null {
  const cleaned = stripMarkdownFences(rawText);
  const candidates = [cleaned];
  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    candidates.push(cleaned.slice(jsonStart, jsonEnd + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (
        parsed &&
        typeof parsed === 'object' &&
        typeof parsed.specialty === 'string' &&
        typeof parsed.reasoning === 'string'
      ) {
        const specialty = parsed.specialty.trim();
        const reasoning = parsed.reasoning.trim();
        if (specialty.length > 0 && reasoning.length > 0) {
          return { specialty, reasoning };
        }
      }
    } catch {
      // încercăm următorul candidat
    }
  }
  return null;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly disclaimer = AI_DISCLAIMER;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly llmClient?: LlmClient,
  ) {}

  async triageSymptoms(input: AiTriageInput) {
    // 1. Preluăm specialitățile reale din baza de date pentru mapare strictă
    const specialties = await this.prisma.specialty.findMany({
      select: { id: true, name: true },
    });

    // 2. Eliminăm datele cu caracter personal (PII) înainte de logare sau apel LLM
    const sanitizedSymptoms = sanitizePii(input.symptomsDescription);
    const specialtyNames = specialties.map((s) => s.name);

    // 3. Apel real către LLM (dacă este configurat și există specialități în DB)
    if (this.llmClient?.isConfigured() && specialties.length > 0) {
      const prompt = buildTriagePrompts({
        sanitizedSymptoms,
        patientAge: input.patientAge,
        durationDays: input.durationDays,
        specialtyNames,
      });

      try {
        this.logger.log(
          `AI triage LLM request (prompt v${prompt.version}, specialties=${specialties.length}, chars=${sanitizedSymptoms.length})`,
        );
        const completion = await this.llmClient.complete({
          systemPrompt: prompt.systemPrompt,
          userPrompt: prompt.userPrompt,
          maxTokens: 300,
          temperature: 0.1,
        });

        const parsed = parseTriageJson(completion.text);
        if (parsed) {
          const matched = this.findSpecialtyInDb(parsed.specialty, specialties);
          if (matched) {
            return {
              suggestedSpecialty: {
                id: matched.id,
                name: matched.name,
              },
              reasoning: truncateText(parsed.reasoning, MAX_REASONING_LENGTH),
              disclaimer: this.disclaimer,
            };
          }
          this.logger.warn(
            `LLM triage a sugerat o specialitate inexistentă în DB ("${parsed.specialty}"); se folosește fallback-ul heuristic.`,
          );
        } else {
          this.logger.warn('LLM triage a returnat un răspuns care nu respectă formatul JSON; se folosește fallback-ul heuristic.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'eroare necunoscută';
        this.logger.warn(`Apelul LLM pentru triaj a eșuat (${message}); se folosește fallback-ul heuristic.`);
      }
    }

    // 4. Fallback heuristic determinist, mapat strict la specialitățile existente în DB
    return this.buildHeuristicTriage(sanitizedSymptoms, specialties, input.patientAge);
  }

  async summarizeConsultation(diagnosis: string, recommendations: string) {
    const sanitizedDiagnosis = sanitizePii(diagnosis);
    const sanitizedRecommendations = sanitizePii(recommendations);

    if (this.llmClient?.isConfigured()) {
      const prompt = buildSummarizePrompts({
        sanitizedDiagnosis,
        sanitizedRecommendations,
      });

      try {
        this.logger.log(`AI summarize LLM request (prompt v${prompt.version})`);
        const completion = await this.llmClient.complete({
          systemPrompt: prompt.systemPrompt,
          userPrompt: prompt.userPrompt,
          maxTokens: 500,
          temperature: 0.3,
        });

        const cleanedSummary = stripMarkdownFences(completion.text);
        if (cleanedSummary.length > 0) {
          return {
            summary: truncateText(cleanedSummary, MAX_SUMMARY_LENGTH),
            disclaimer: this.disclaimer,
          };
        }
        this.logger.warn('LLM summarize a returnat un text gol; se folosește rezumatul fallback.');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'eroare necunoscută';
        this.logger.warn(`Apelul LLM pentru rezumat a eșuat (${message}); se folosește rezumatul fallback.`);
      }
    }

    return {
      summary: truncateText(
        `Pe scurt: Medicul a identificat că aveți ${sanitizedDiagnosis}. Pentru a vă simți mai bine, a recomandat: ${sanitizedRecommendations}. Urmați cu atenție indicațiile și reveniți la control dacă simptomele persistă.`,
        MAX_SUMMARY_LENGTH,
      ),
      disclaimer: this.disclaimer,
    };
  }

  /**
   * Rezumat legat de o programare. Ordinea verificărilor: programare (404), acces (403), apoi status/notiță (409/400/404).
   * Generatorului i se dau doar diagnosis și recommendations, niciodată clinicalNotes sau date identificabile.
   */
  async summarizeForAppointment(userId: string, input: AiSummarizeInput) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: input.appointmentId },
      select: { id: true, patientId: true, status: true, startTime: true, doctor: { select: { userId: true } } },
    });
    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }

    const isDoctor = appointment.doctor.userId === userId;
    if (!isDoctor && appointment.patientId !== userId) {
      throw new ForbiddenException('Nu aveți permisiunea de a genera rezumatul acestei consultații.');
    }

    if (input.diagnosis !== undefined && input.recommendations !== undefined) {
      if (!isDoctor) {
        throw new ForbiddenException('Doar medicul programării poate previzualiza un rezumat dintr-un draft.');
      }
      // Aceleași reguli ca la salvarea notiței
      if (appointment.status !== AppointmentStatus.CONFIRMED && appointment.status !== AppointmentStatus.COMPLETED) {
        throw new ConflictException(
          `Rezumatul nu poate fi generat deoarece programarea este ${appointment.status.toLowerCase()}.`,
        );
      }
      if (appointment.startTime.getTime() > Date.now()) {
        throw new BadRequestException('Rezumatul nu poate fi generat înainte de începerea programării.');
      }
      const draft = await this.summarizeConsultation(input.diagnosis, input.recommendations);
      return { appointmentId: appointment.id, ...draft, persisted: false };
    }

    const note = await this.prisma.consultationNote.findUnique({
      where: { appointmentId: appointment.id },
      select: { diagnosis: true, recommendations: true, aiSummary: true },
    });
    if (!note) {
      throw new NotFoundException('Notița de consultație nu a fost găsită.');
    }

    // Pacientul nu suprascrie un rezumat existent (poate fi editat de medic)
    if (!isDoctor && note.aiSummary) {
      return { appointmentId: appointment.id, summary: note.aiSummary, disclaimer: this.disclaimer, persisted: true };
    }

    const generated = await this.summarizeConsultation(note.diagnosis, note.recommendations);
    try {
      await this.prisma.consultationNote.update({
        where: { appointmentId: appointment.id },
        data: { aiSummary: generated.summary },
      });
    } catch (error) {
      // Notița a fost ștearsă între timp
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Notița de consultație nu a fost găsită.');
      }
      throw error;
    }
    return { appointmentId: appointment.id, ...generated, persisted: true };
  }

  private findSpecialtyInDb(candidateName: string, specialties: SpecialtyRecord[]): SpecialtyRecord | undefined {
    const normalizedCandidate = normalizeText(candidateName);
    return specialties.find((s) => normalizeText(s.name) === normalizedCandidate);
  }

  private buildHeuristicTriage(
    sanitizedSymptoms: string,
    specialties: SpecialtyRecord[],
    patientAge?: number,
  ) {
    const normalizedSymptoms = normalizeText(sanitizedSymptoms);
    let candidateName: string | undefined;
    let bestScore = 0;

    for (const rule of HEURISTIC_RULES) {
      const score = rule.patterns.reduce((acc, pattern) => acc + (pattern.test(normalizedSymptoms) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        candidateName = rule.specialty;
      }
    }

    if (!candidateName && patientAge !== undefined && patientAge < 18) {
      candidateName = 'Pediatrie';
    }

    // Mapare strictă pe specialitățile din DB; dacă nu există potrivire, preferăm Medicină Generală sau prima specialitate
    const matched =
      (candidateName ? this.findSpecialtyInDb(candidateName, specialties) : undefined) ??
      this.findSpecialtyInDb('Medicină Generală', specialties) ??
      specialties[0];

    const resolvedName = matched?.name ?? candidateName ?? 'Medicină Generală';

    return {
      suggestedSpecialty: {
        id: matched?.id,
        name: resolvedName,
      },
      reasoning: `Pe baza simptomelor descrise, vă recomandăm o primă evaluare la specialitatea ${resolvedName}. Un medic specialist vă poate oferi o consultație completă și recomandări personalizate.`,
      disclaimer: this.disclaimer,
    };
  }
}
