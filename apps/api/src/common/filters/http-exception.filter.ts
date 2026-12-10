import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { ZodError } from 'zod';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | object = 'A apărut o eroare internă de server';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      message = typeof res === 'object' && res !== null && 'message' in res ? (res as any).message : res;
    } else if (exception instanceof ZodError) {
      // Date de intrare invalide (schemele Zod partajate): eroare a clientului, nu a serverului
      status = HttpStatus.BAD_REQUEST;
      message = exception.issues.map((issue) => issue.message);
    } else if (typeof exception === 'object' && exception !== null) {
      const err = exception as any;
      // Handle PostgreSQL GiST exclusion constraint error (code 23P01)
      if (err.code === '23P01' || err.message?.includes('no_overlapping_appointments')) {
        status = HttpStatus.CONFLICT;
        message = 'Intervalul orar selectat se suprapune cu o altă programare a medicului.';
      } else if (err.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'O înregistrare cu aceste date unice există deja în sistem.';
      } else if (err.code === 'P2025') {
        // Prisma: înregistrarea vizată (update/delete/findUniqueOrThrow) nu există
        status = HttpStatus.NOT_FOUND;
        message = 'Înregistrarea nu a fost găsită.';
      } else if (err.code === 'P2003') {
        // Prisma: cheie străină invalidă (ex. medic/pacient inexistent)
        status = HttpStatus.BAD_REQUEST;
        message = 'Datele trimise fac referire la o înregistrare inexistentă.';
      } else {
        this.logger.error('Unhandled Database / System Exception:', exception);
      }
    }

    response.status(status).json({
      statusCode: status,
      timestamp: new Date().toISOString(),
      message,
    });
  }
}
