import { z } from 'zod';

const MAX_ITEMS = 50;
const MAX_ITEM_LENGTH = 200;

function medicalList(label: string) {
  return z
    .array(
      z
        .string({ invalid_type_error: `${label}: fiecare element trebuie să fie text.` })
        .trim()
        .min(1, `${label}: elementele nu pot fi goale.`)
        .max(MAX_ITEM_LENGTH, `${label}: fiecare element poate avea cel mult ${MAX_ITEM_LENGTH} de caractere.`),
      { invalid_type_error: `${label}: trebuie să fie o listă.` },
    )
    .max(MAX_ITEMS, `${label}: sunt permise cel mult ${MAX_ITEMS} de elemente.`)
    .default([]);
}

/** Body-ul pentru PUT /users/medical-record. Câmpurile lipsă devin liste goale; câmpurile necunoscute sunt respinse. */
export const updateMedicalRecordSchema = z
  .object(
    {
      allergies: medicalList('Alergii'),
      chronicConditions: medicalList('Afecțiuni cronice'),
      currentMedications: medicalList('Medicație curentă'),
    },
    {
      invalid_type_error: 'Dosarul medical trebuie trimis ca obiect JSON.',
      required_error: 'Dosarul medical trebuie trimis ca obiect JSON.',
    },
  )
  .strict('Dosarul medical conține câmpuri nepermise.');

export type UpdateMedicalRecordInput = z.infer<typeof updateMedicalRecordSchema>;
