import { z } from 'zod';

const RATING_MESSAGE = 'Nota trebuie să fie un număr întreg între 1 și 5.';
const PAGE_MESSAGE = 'Pagina trebuie să fie un număr întreg mai mare sau egal cu 1.';
const LIMIT_MESSAGE = 'Dimensiunea paginii trebuie să fie între 1 și 50.';

export const createReviewSchema = z
  .object(
    {
      appointmentId: z
        .string({ required_error: 'Programarea este obligatorie.', invalid_type_error: 'Programare invalidă.' })
        .uuid('Programare invalidă.'),
      rating: z
        .number({ required_error: RATING_MESSAGE, invalid_type_error: RATING_MESSAGE })
        .int(RATING_MESSAGE)
        .min(1, RATING_MESSAGE)
        .max(5, RATING_MESSAGE),
      comment: z
        .string({ invalid_type_error: 'Comentariul trebuie să fie un text.' })
        .trim()
        .max(1000, 'Comentariul poate avea cel mult 1000 de caractere.')
        .optional(),
    },
    { invalid_type_error: 'Date invalide.', required_error: 'Date invalide.' },
  )
  .strict('Cererea conține câmpuri necunoscute.');

export const reviewListQuerySchema = z.object({
  page: z.coerce
    .number({ invalid_type_error: PAGE_MESSAGE })
    .int(PAGE_MESSAGE)
    .min(1, PAGE_MESSAGE)
    .max(1_000_000, 'Pagina cerută este prea mare.')
    .default(1),
  limit: z.coerce
    .number({ invalid_type_error: LIMIT_MESSAGE })
    .int(LIMIT_MESSAGE)
    .min(1, LIMIT_MESSAGE)
    .max(50, LIMIT_MESSAGE)
    .default(10),
});

export type CreateReviewInput = z.output<typeof createReviewSchema>;
export type ReviewListQuery = z.output<typeof reviewListQuerySchema>;
