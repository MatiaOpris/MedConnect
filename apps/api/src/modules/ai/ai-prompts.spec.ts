import { AI_DISCLAIMER } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';
import { AiService } from './ai.service';
import { containsPotentialPii, sanitizePii } from './pii-sanitizer';
import { buildSummarizePrompts, SUMMARIZE_PROMPT_VERSION } from './prompts/summarize.prompt';
import { buildTriagePrompts, TRIAGE_PROMPT_VERSION } from './prompts/triage.prompt';

/**
 * Verifică prompturile versionate și cel puțin 5 scenarii fictive anonimizate (#118, #119).
 */
describe('AI Prompts & Fictional Triage Scenarios (#118, #119)', () => {
  const seededSpecialties = [
    { id: 'spec-1', name: 'Cardiologie' },
    { id: 'spec-2', name: 'Dermatologie' },
    { id: 'spec-3', name: 'Neurologie' },
    { id: 'spec-4', name: 'Pediatrie' },
    { id: 'spec-5', name: 'Medicină Generală' },
    { id: 'spec-6', name: 'Oftalmologie' },
    { id: 'spec-7', name: 'Psihiatrie' },
    { id: 'spec-8', name: 'Ortopedie' },
  ];

  const mockPrisma = {
    specialty: {
      findMany: jest.fn().mockResolvedValue(seededSpecialties),
    },
  } as unknown as PrismaService;

  const service = new AiService(mockPrisma);

  const fictionalCases = [
    {
      label: 'Caz 1 — Palpitații și presiune toracică',
      symptomsDescription: 'Am palpitații frecvente, puls accelerat și ușoară presiune în piept la efort.',
      patientAge: 46,
      durationDays: 3,
      expectedSpecialty: 'Cardiologie',
    },
    {
      label: 'Caz 2 — Erupție cutanată și mâncărimi',
      symptomsDescription: 'Mi-a apărut o erupție roșie pe brațe cu mâncărimi intense după expunere la soare.',
      patientAge: 29,
      durationDays: 4,
      expectedSpecialty: 'Dermatologie',
    },
    {
      label: 'Caz 3 — Migrene recurente și amețeli',
      symptomsDescription: 'Am dureri de cap pulsatile pe partea stângă, amețeli și sensibilitate la lumină.',
      patientAge: 34,
      durationDays: 5,
      expectedSpecialty: 'Neurologie',
    },
    {
      label: 'Caz 4 — Vedere încețoșată și lăcrimare',
      symptomsDescription: 'De câteva zile am vedere încețoșată la distanță și lăcrimare excesivă la ochiul drept.',
      patientAge: 40,
      durationDays: 2,
      expectedSpecialty: 'Oftalmologie',
    },
    {
      label: 'Caz 5 — Durere articulară la genunchi',
      symptomsDescription: 'Am durere puternică la articulația genunchiului după alergare și umflătură locală.',
      patientAge: 27,
      durationDays: 2,
      expectedSpecialty: 'Ortopedie',
    },
    {
      label: 'Caz 6 — Anxietate și insomnie',
      symptomsDescription: 'Trec printr-o perioadă cu anxietate intensă, atacuri de panică și insomnie severă.',
      patientAge: 31,
      durationDays: 14,
      expectedSpecialty: 'Psihiatrie',
    },
    {
      label: 'Caz 7 — Simptome generale nespecifice (copil)',
      symptomsDescription: 'Copil cu febră ușoară, tuse seacă și lipsa poftei de mâncare de două zile.',
      patientAge: 7,
      durationDays: 2,
      expectedSpecialty: 'Pediatrie',
    },
  ];

  it('păstrează versiuni explicite pentru prompturile de triaj și rezumat', () => {
    expect(TRIAGE_PROMPT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(SUMMARIZE_PROMPT_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('construiește promptul de triaj strict pe specialitățile din DB și fără PII', () => {
    const sanitized = sanitizePii('Mă numesc Popescu Ion, tel 0722111222, am amețeli și migrene.');
    const built = buildTriagePrompts({
      sanitizedSymptoms: sanitized,
      patientAge: 35,
      durationDays: 3,
      specialtyNames: seededSpecialties.map((s) => s.name),
    });

    expect(containsPotentialPii(built.userPrompt)).toBe(false);
    expect(built.systemPrompt).toContain('Cardiologie');
    expect(built.systemPrompt).toContain('Neurologie');
    expect(built.systemPrompt).toContain('JSON');
    expect(built.systemPrompt).toContain('112');
    expect(built.userPrompt).toContain('Vârstă orientativă: 35 ani');
    expect(built.userPrompt).toContain('Durată simptome: 3 zile');
  });

  it('construiește promptul de rezumat strict din diagnostic și recomandări, fără PII', () => {
    const built = buildSummarizePrompts({
      sanitizedDiagnosis: 'Rinită alergică sezonieră',
      sanitizedRecommendations: 'Antihistaminic seara timp de 10 zile și evitarea alergenilor.',
    });

    expect(built.systemPrompt).toContain('empatic');
    expect(built.systemPrompt).toContain('EXCLUSIV');
    expect(built.userPrompt).toContain('Rinită alergică sezonieră');
    expect(built.userPrompt).toContain('Antihistaminic seara');
  });

  it.each(fictionalCases)('$label → $expectedSpecialty cu disclaimer obligatoriu', async (scenario) => {
    expect(containsPotentialPii(scenario.symptomsDescription)).toBe(false);

    const result = await service.triageSymptoms({
      symptomsDescription: scenario.symptomsDescription,
      patientAge: scenario.patientAge,
      durationDays: scenario.durationDays,
    });

    expect(result.suggestedSpecialty.name).toBe(scenario.expectedSpecialty);
    expect(result.suggestedSpecialty.id).toBeDefined();
    expect(result.reasoning.length).toBeGreaterThan(20);
    expect(result.disclaimer).toBe(AI_DISCLAIMER);
    expect(result.disclaimer).toContain('Sugestie orientativă, nu diagnostic');
  });
});
