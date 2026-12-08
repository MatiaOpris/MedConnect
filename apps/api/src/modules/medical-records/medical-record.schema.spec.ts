import { medicalRecordSchema } from '@medconnect/shared';

const valid = { allergies: ['Polen'], chronicConditions: [], currentMedications: [] };

describe('medicalRecordSchema', () => {
  it('acceptă un dosar valid, inclusiv liste goale', () => {
    expect(medicalRecordSchema.parse(valid)).toEqual(valid);
  });

  it('face trim și elimină duplicatele', () => {
    const out = medicalRecordSchema.parse({ ...valid, allergies: [' Polen ', 'Polen', 'Praf'] });
    expect(out.allergies).toEqual(['Polen', 'Praf']);
  });

  it('respinge string-uri goale după trim', () => {
    expect(medicalRecordSchema.safeParse({ ...valid, allergies: ['  '] }).success).toBe(false);
  });

  it('limita de 100 de caractere per element', () => {
    expect(medicalRecordSchema.safeParse({ ...valid, allergies: ['a'.repeat(100)] }).success).toBe(true);
    expect(medicalRecordSchema.safeParse({ ...valid, allergies: ['a'.repeat(101)] }).success).toBe(false);
  });

  it('limita de 30 de elemente per listă', () => {
    const list = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    expect(medicalRecordSchema.safeParse({ ...valid, currentMedications: list(30) }).success).toBe(true);
    expect(medicalRecordSchema.safeParse({ ...valid, currentMedications: list(31) }).success).toBe(false);
  });

  it('toate câmpurile sunt obligatorii', () => {
    expect(medicalRecordSchema.safeParse({ allergies: [], chronicConditions: [] }).success).toBe(false);
  });

  it('respinge câmpuri necunoscute și tipuri greșite', () => {
    expect(medicalRecordSchema.safeParse({ ...valid, patientId: 'x' }).success).toBe(false);
    expect(medicalRecordSchema.safeParse({ ...valid, allergies: 'Polen' }).success).toBe(false);
    expect(medicalRecordSchema.safeParse({ ...valid, allergies: [1] }).success).toBe(false);
  });
});
