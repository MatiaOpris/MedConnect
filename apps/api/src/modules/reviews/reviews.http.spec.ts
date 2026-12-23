import { CanActivate, ExecutionContext, INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { UserRole } from '@medconnect/shared';
import request from 'supertest';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ReviewsController } from './reviews.controller';
import { ReviewsService } from './reviews.service';

/** Doar autentificarea JWT e înlocuită (rolul vine din `x-test-role`); RolesGuard rămâne cel real. */
class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const role = req.headers['x-test-role'];
    if (!role) throw new UnauthorizedException();
    req.user = { id: 'user-1', email: 'user@example.com', role };
    return true;
  }
}

describe('Recenzii (HTTP)', () => {
  let app: INestApplication;
  const service = {
    createReview: jest.fn().mockResolvedValue({ id: 'review-1' }),
    getDoctorReviews: jest.fn().mockResolvedValue({ count: 0, data: [] }),
  };
  const body = { appointmentId: '3f2b8c1e-6a4d-4e0a-9b57-0c1d2e3f4a5b', rating: 5 };
  const post = (role?: UserRole) => {
    const req = request(app.getHttpServer()).post('/api/reviews');
    return role ? req.set('x-test-role', role) : req;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ReviewsController],
      providers: [{ provide: ReviewsService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.clearAllMocks());

  it('pacientul primește 201', async () => {
    const res = await post(UserRole.PATIENT).send(body);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ id: 'review-1' });
    expect(service.createReview).toHaveBeenCalledWith('user-1', body);
  });

  it('fără sesiune: 401', async () => {
    expect((await post().send(body)).status).toBe(401);
    expect(service.createReview).not.toHaveBeenCalled();
  });

  it.each([UserRole.DOCTOR, UserRole.ADMIN])('rolul %s primește 403', async (role) => {
    expect((await post(role).send(body)).status).toBe(403);
    expect(service.createReview).not.toHaveBeenCalled();
  });

  it('date invalide sau câmpuri necunoscute: 400', async () => {
    expect((await post(UserRole.PATIENT).send({ ...body, rating: 6 })).status).toBe(400);
    expect((await post(UserRole.PATIENT).send({ ...body, patientId: 'x' })).status).toBe(400);
    expect(service.createReview).not.toHaveBeenCalled();
  });

  it('lista este publică și validează paginarea', async () => {
    const ok = await request(app.getHttpServer()).get('/api/doctors/doctor-1/reviews?page=2&limit=5');
    expect(ok.status).toBe(200);
    expect(service.getDoctorReviews).toHaveBeenCalledWith('doctor-1', { page: 2, limit: 5 });
    const bad = await request(app.getHttpServer()).get('/api/doctors/doctor-1/reviews?limit=51');
    expect(bad.status).toBe(400);
  });
});
