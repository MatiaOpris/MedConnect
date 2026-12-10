import type { AiTriageInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export interface AiTriageResult {
  suggestedSpecialty: {
    id?: string;
    name: string;
  };
  reasoning: string;
  disclaimer: string;
}

export function submitAiTriage(input: AiTriageInput) {
  return fetchApi<AiTriageResult>('/ai/triage', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
