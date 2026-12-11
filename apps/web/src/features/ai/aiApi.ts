import type { AiTriageInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';
import { z } from 'zod';

const summaryPreviewSchema = z.object({
  appointmentId: z.string(),
  summary: z.string().trim().min(1),
  disclaimer: z.string().trim().min(1),
  persisted: z.literal(false),
});

export async function previewConsultationSummary(
  appointmentId: string,
  draft: { diagnosis: string; recommendations: string },
  token: string | null,
  signal?: AbortSignal,
) {
  // Both draft fields select the non-persisting API mode. Never send clinical notes.
  const response = await fetchApi<unknown>('/ai/summarize', {
    method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify({ appointmentId, diagnosis: draft.diagnosis, recommendations: draft.recommendations }), signal,
  });
  const result = summaryPreviewSchema.parse(response);
  if (result.appointmentId !== appointmentId) throw new Error('Rezumatul nu aparține programării curente.');
  return result;
}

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
