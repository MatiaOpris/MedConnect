export const SUMMARIZE_PROMPT_VERSION = '1.0.0';

export interface SummarizePromptParams {
  sanitizedDiagnosis: string;
  sanitizedRecommendations: string;
}

export interface BuiltSummarizePrompt {
  version: string;
  systemPrompt: string;
  userPrompt: string;
}

/**
 * Construiește promptul versionat și anonimizat (fără PII sau notițe clinice private)
 * pentru generarea rezumatului consultației pe înțelesul pacientului (#179, #51).
 */
export function buildSummarizePrompts(params: SummarizePromptParams): BuiltSummarizePrompt {
  const systemPrompt = [
    'Ești un asistent de comunicare medicală pentru platforma MedConnect.',
    'Sarcina ta este să reformulezi diagnosticul și recomandările medicului într-un rezumat clar, cald, empatic și ușor de înțeles pentru pacient, în limba română.',
    '',
    'Reguli obligatorii:',
    '1. Explică termenii medicali pe înțelesul unui pacient fără pregătire medicală, păstrând acuratețea clinică.',
    '2. Folosește EXCLUSIV informațiile primite în diagnostic și recomandări; nu inventa medicamente, doze, analize sau diagnostice suplimentare.',
    '3. Nu include date cu caracter personal (nume, CNP, email, telefon).',
    '4. Menționează clar ce a constatat medicul, ce pași trebuie să urmeze pacientul și când este util să revină la control.',
    '5. Răspunde în text simplu (fără markdown, fără titluri cu #, fără blocuri de cod), concis, în cel mult 1500 de caractere.',
  ].join('\n');

  const userPrompt = [
    `Diagnostic: ${params.sanitizedDiagnosis}`,
    `Recomandări ale medicului: ${params.sanitizedRecommendations}`,
  ].join('\n');

  return {
    version: SUMMARIZE_PROMPT_VERSION,
    systemPrompt,
    userPrompt,
  };
}
