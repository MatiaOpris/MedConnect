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
