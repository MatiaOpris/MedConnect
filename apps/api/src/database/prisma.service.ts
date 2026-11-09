import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log('Conexiunea la baza de date PostgreSQL a fost stabilită.');
    } catch (error) {
      this.logger.warn(
        'Nu s-a putut stabili conexiunea la PostgreSQL pe portul 5432. Asigurați-vă că baza de date rulează (ex: npm run docker:up).',
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
