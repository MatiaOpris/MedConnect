import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

/** Verificare de stare pentru platforma de hosting (healthCheckPath). Nu atinge baza de date. */
@ApiTags('Sistem')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Verificare de stare a serviciului' })
  check() {
    return { status: 'ok' };
  }
}
