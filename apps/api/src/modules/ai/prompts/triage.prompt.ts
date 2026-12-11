export const TRIAGE_PROMPT_VERSION = '1.0.0';

export interface TriagePromptParams {
  sanitizedSymptoms: string;
  patientAge?: number;
  durationDays?: number;
  specialtyNames: string[];
}

export interface BuiltPrompt {
  version: string;
  systemPrompt: string;
  userPrompt: string;
}

/**
 * Construiește promptul versionat și anonimizat (fără PII) pentru triajul orientativ AI (#118, #177).
 * Obligă modelul să aleagă strict o specialitate din lista existentă în baza de date.
 */
export function buildTriagePrompts(params: TriagePromptParams): BuiltPrompt {
  const allowedList = params.specialtyNames.map((name) => `- ${name}`).join('\n');

  const systemPrompt = [
    'Ești un asistent virtual de triaj orientativ pentru platforma medicală MedConnect.',
    'Sarcina ta este să recomanzi O SINGURĂ specialitate medicală din lista exactă de mai jos, pe baza simptomelor anonimizate.',
    '',
    'Specialități disponibile în platformă (alege STRICT una dintre acestea, exact cum este scrisă):',
    allowedList,
    '',
    'Reguli obligatorii:',
    '1. Nu pune un diagnostic medical definitiv și nu prescrie medicamente sau doze.',
    '2. Nu solicita și nu repeta date cu caracter personal (nume, CNP, email, telefon).',
    '3. Dacă simptomele sugerează o urgență majoră (durere toracică severă, dificultăți grave de respirație, semne de AVC, pierdere de cunoștință), menționează explicit apelarea serviciului de urgență 112 în justificare.',
    '4. Răspunde STRICT în format JSON valid, fără blocuri markdown și fără text suplimentar:',
    '{"specialty": "<nume exact din lista de mai sus>", "reasoning": "<explicație clară și empatică de 2 fraze în limba română>"}',
  ].join('\n');

  const details: string[] = [`Simptome descrise (anonimizate): ${params.sanitizedSymptoms}`];
  if (params.patientAge !== undefined) {
    details.push(`Vârstă orientativă: ${params.patientAge} ani`);
  }
  if (params.durationDays !== undefined) {
    details.push(`Durată simptome: ${params.durationDays} zile`);
  }

  return {
    version: TRIAGE_PROMPT_VERSION,
    systemPrompt,
    userPrompt: details.join('\n'),
  };
}
