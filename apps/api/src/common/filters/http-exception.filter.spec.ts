import { ArgumentsHost, BadRequestException, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { HttpExceptionFilter } from './http-exception.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;

  new HttpExceptionFilter().catch(exception, host);

  return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

describe('HttpExceptionFilter', () => {
  it('ZodError devine 400 cu mesajele de validare', () => {
    const schema = z.object({
      limit: z.number().max(50, 'Limita maximă este 50'),
      city: z.string().min(2, 'Orașul este prea scurt'),
    });
    const result = schema.safeParse({ limit: 500, city: 'a' });
    if (result.success) throw new Error('schema ar fi trebuit să respingă datele');

    const { status, body } = run(result.error);

    expect(status).toBe(400);
    expect(body.message).toEqual(['Limita maximă este 50', 'Orașul este prea scurt']);
  });

  it('păstrează statusul și mesajul excepțiilor HTTP', () => {
    expect(run(new NotFoundException('Lipsă')).status).toBe(404);
    expect(run(new BadRequestException('Cerere greșită')).body.message).toBe('Cerere greșită');
  });

  it('mapează suprapunerea de programări (23P01) la 409', () => {
    const { status, body } = run({ code: '23P01', message: 'no_overlapping_appointments' });

    expect(status).toBe(409);
    expect(body.message).toMatch(/suprapune/);
  });

  it('mapează P2025 (înregistrare inexistentă) la 404 fără detalii interne', () => {
    const { status, body } = run({
      code: 'P2025',
      message: 'An operation failed because it depends on one or more records that were required but not found. table "MedicalRecord"',
      meta: { modelName: 'MedicalRecord' },
    });

    expect(status).toBe(404);
    expect(body.message).toBe('Înregistrarea nu a fost găsită.');
    expect(JSON.stringify(body)).not.toContain('MedicalRecord');
  });

  it('mapează P2003 (cheie străină invalidă) la 400 fără detalii interne', () => {
    const { status, body } = run({
      code: 'P2003',
      message: 'Foreign key constraint failed on the field: `Appointment_doctorId_fkey (index)`',
      meta: { field_name: 'Appointment_doctorId_fkey (index)' },
    });

    expect(status).toBe(400);
    expect(body.message).toBe('Datele trimise fac referire la o înregistrare inexistentă.');
    expect(JSON.stringify(body)).not.toContain('fkey');
  });

  it('un cod Prisma necunoscut rămâne 500 fără detalii', () => {
    const { status, body } = run({ code: 'P1001', message: 'Can\'t reach database server at db:5432' });

    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('5432');
  });

  it('o eroare necunoscută rămâne 500 și nu expune detalii', () => {
    const { status, body } = run(new Error('parola bazei de date: secret'));

    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});
