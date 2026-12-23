import { z } from 'zod';
import { DoctorApprovalStatus } from '@medconnect/shared';

const allowed = Object.values(DoctorApprovalStatus).join(', ');

/** Body-ul pentru PATCH /admin/doctors/:id/status. */
export const updateDoctorStatusSchema = z.object(
  {
    status: z.nativeEnum(DoctorApprovalStatus, {
      errorMap: () => ({ message: `Statusul trebuie să fie unul dintre: ${allowed}.` }),
    }),
  },
  {
    required_error: 'Statusul trebuie trimis ca obiect JSON.',
    invalid_type_error: 'Statusul trebuie trimis ca obiect JSON.',
  },
);

/** Query-ul pentru GET /admin/reviews. */
export const listReviewsSchema = z.object({
  page: z.coerce
    .number()
    .int('Pagina trebuie să fie un număr întreg.')
    .min(1, 'Pagina trebuie să fie cel puțin 1.')
    .max(100_000, 'Pagina poate fi cel mult 100000.')
    .default(1),
  limit: z.coerce
    .number()
    .int('Limita trebuie să fie un număr întreg.')
    .min(1, 'Limita trebuie să fie cel puțin 1.')
    .max(50, 'Limita poate fi cel mult 50.')
    .default(20),
});
