import { z } from 'zod';

const MAX_TEXT_LENGTH = 2000;

function requiredText(label: string) {
  return z
    .string({ required_error: `${label} este obligatoriu.`, invalid_type_error: `${label} trebuie să fie text.` })
    .trim()
    .min(1, `${label} este obligatoriu.`)
    .max(MAX_TEXT_LENGTH, `${label} poate avea cel mult ${MAX_TEXT_LENGTH} de caractere.`);
}

/** Body-ul pentru POST /ai/summarize. Câmpurile necunoscute sunt respinse. */
export const summarizeConsultationSchema = z
  .object(
    {
      diagnosis: requiredText('Diagnosticul'),
      recommendations: requiredText('Recomandările'),
    },
    {
      required_error: 'Datele consultației trebuie trimise ca obiect JSON.',
      invalid_type_error: 'Datele consultației trebuie trimise ca obiect JSON.',
    },
  )
  .strict('Cererea conține câmpuri nepermise.');

export type SummarizeConsultationInput = z.infer<typeof summarizeConsultationSchema>;
