import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { parseBody } from './parse-body';

describe('parseBody', () => {
  const schema = z.object({ items: z.array(z.object({ name: z.string().min(2, 'Prea scurt') })) });

  const messagesOf = (body: unknown, s: z.ZodSchema = schema) => {
    try {
      parseBody(s, body);
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      return ((e as BadRequestException).getResponse() as { message: string[] }).message;
    }
    throw new Error('expected parseBody to throw');
  };

  it('returnează datele valide', () => {
    expect(parseBody(schema, { items: [{ name: 'ok' }] })).toEqual({ items: [{ name: 'ok' }] });
  });

  it('prefixează mesajele cu calea elementului invalid', () => {
    expect(messagesOf({ items: [{ name: 'ok' }, { name: 'x' }] })).toEqual(['items.1.name: Prea scurt']);
  });

  it('lasă nemodificate mesajele fără cale', () => {
    expect(messagesOf('abc', z.string().min(5, 'Prea scurt'))).toEqual(['Prea scurt']);
  });
});
