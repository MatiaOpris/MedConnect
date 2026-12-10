import { z } from 'zod';

/** Body-ul pentru POST /specialties. Câmpurile necunoscute sunt respinse. */
export const createSpecialtySchema = z
  .object(
    {
      name: z
        .string({
          required_error: 'Numele specialității este obligatoriu.',
          invalid_type_error: 'Numele specialității trebuie să fie text.',
        })
        .trim()
        .min(2, 'Numele specialității trebuie să aibă cel puțin 2 caractere.')
        .max(100, 'Numele specialității poate avea cel mult 100 de caractere.'),
      description: z
        .string({ invalid_type_error: 'Descrierea trebuie să fie text.' })
        .trim()
        .max(500, 'Descrierea poate avea cel mult 500 de caractere.')
        .optional(),
    },
    {
      required_error: 'Specialitatea trebuie trimisă ca obiect JSON.',
      invalid_type_error: 'Specialitatea trebuie trimisă ca obiect JSON.',
    },
  )
  .strict('Specialitatea conține câmpuri nepermise.');

export type CreateSpecialtyInput = z.infer<typeof createSpecialtySchema>;
