import { createVideoTokenRequestSchema, CreateVideoTokenRequest } from '@medconnect/shared';
import { BadRequestException } from '@nestjs/common';

export class CreateVideoTokenDto implements CreateVideoTokenRequest {
  userName!: string;

  static parse(input: unknown): CreateVideoTokenDto {
    const result = createVideoTokenRequestSchema.safeParse(input);
    if (!result.success) {
      throw new BadRequestException(result.error.issues[0]?.message ?? 'Date invalide');
    }

    return result.data;
  }
}
