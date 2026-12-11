import { CanActivate, ExecutionContext, INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '@medconnect/shared';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

class TestJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    const role = req.headers['x-test-role'];
    if (!role) throw new UnauthorizedException();
    req.user = { id: 'patient-1', role };
    return true;
  }
}

describe('PaymentsController protected routes (HTTP)', () => {
  let app: INestApplication;
  const payments = { createSetupIntent: jest.fn().mockResolvedValue({ setupIntentId: 'seti_test' }) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PaymentsController], providers: [{ provide: PaymentsService, useValue: payments }],
    }).overrideGuard(JwtAuthGuard).useClass(TestJwtGuard).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterAll(async () => { await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  it('rejects anonymous SetupIntent creation with 401', async () => {
    const response = await request(app.getHttpServer()).post('/api/payments/setup-intent').send({});
    expect(response.status).toBe(401);
    expect(payments.createSetupIntent).not.toHaveBeenCalled();
  });

  it('rejects non-patients with 403', async () => {
    const response = await request(app.getHttpServer()).post('/api/payments/setup-intent').set('x-test-role', UserRole.DOCTOR).send({});
    expect(response.status).toBe(403);
    expect(payments.createSetupIntent).not.toHaveBeenCalled();
  });

  it('derives patient identity from the authenticated request', async () => {
    const response = await request(app.getHttpServer()).post('/api/payments/setup-intent').set('x-test-role', UserRole.PATIENT).send({ patientId: 'attacker' });
    expect(response.status).toBe(201);
    expect(payments.createSetupIntent).toHaveBeenCalledWith('patient-1');
  });
});
