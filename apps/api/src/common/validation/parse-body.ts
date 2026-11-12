import { BadRequestException } from '@nestjs/common';
import { ZodSchema } from 'zod';

/**
 * Validează cu schema Zod partajată; datele invalide devin 400 cu mesajele schemei.
 * Mesajele cu cale primesc prefixul câmpului (ex. "slots.1.endTime: ..."), ca clientul să știe ce element e greșit.
 */
export function parseBody<T>(schema: ZodSchema<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException(
      result.error.issues.map((issue) =>
        issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
      ),
    );
  }
  return result.data;
}
