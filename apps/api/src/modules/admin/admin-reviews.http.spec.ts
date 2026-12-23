import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '@medconnect/shared';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';

/** Autentificare falsă: rolul vine din headerul `x-test-role`; RolesGuard rămâne cel real. */
class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const role = req.headers['x-test-role'];
    if (!role) throw new UnauthorizedException();
    req.user = { id: 'user-1', email: 'user@example.com', role };
    return true;
  }
}

describe('Dashboard admin și moderarea recenziilor (HTTP)', () => {
  let app: INestApplication;

  const adminService = {
    getDashboardStats: jest.fn(),
    listReviews: jest.fn(),
    deleteReview: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [{ provide: AdminService, useValue: adminService }],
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

  beforeEach(() => {
    jest.resetAllMocks();
    adminService.getDashboardStats.mockResolvedValue({});
    adminService.listReviews.mockResolvedValue({ items: [] });
    adminService.deleteReview.mockResolvedValue({ deleted: true });
  });

  const routes: Array<['get' | 'delete', string]> = [
    ['get', '/api/admin/dashboard/stats'],
    ['get', '/api/admin/reviews'],
    ['delete', '/api/admin/reviews/r-1'],
  ];
  const call = (method: 'get' | 'delete', url: string, role?: UserRole) => {
    const req = request(app.getHttpServer())[method](url);
    return role ? req.set('x-test-role', role) : req;
  };

  it.each(routes)('%s %s: 401 fără sesiune, 403 pentru pacient și medic', async (method, url) => {
    expect((await call(method, url)).status).toBe(401);
    expect((await call(method, url, UserRole.PATIENT)).status).toBe(403);
    expect((await call(method, url, UserRole.DOCTOR)).status).toBe(403);
    expect(adminService.getDashboardStats).not.toHaveBeenCalled();
    expect(adminService.listReviews).not.toHaveBeenCalled();
    expect(adminService.deleteReview).not.toHaveBeenCalled();
  });

  it.each(routes)('%s %s: 200 pentru admin', async (method, url) => {
    expect((await call(method, url, UserRole.ADMIN)).status).toBe(200);
  });

  it('paginarea are valori implicite și acceptă parametrii din query', async () => {
    await call('get', '/api/admin/reviews', UserRole.ADMIN);
    expect(adminService.listReviews).toHaveBeenLastCalledWith(1, 20);

    await call('get', '/api/admin/reviews?page=2&limit=50', UserRole.ADMIN);
    expect(adminService.listReviews).toHaveBeenLastCalledWith(2, 50);
  });

  it.each(['limit=51', 'limit=0', 'page=0', 'page=abc', 'page=1.5'])('respinge %s cu 400', async (query) => {
    const res = await call('get', `/api/admin/reviews?${query}`, UserRole.ADMIN);

    expect(res.status).toBe(400);
    expect(adminService.listReviews).not.toHaveBeenCalled();
  });

  it('recenzia inexistentă primește 404', async () => {
    adminService.deleteReview.mockRejectedValue(new NotFoundException('Recenzia nu a fost găsită.'));

    const res = await call('delete', '/api/admin/reviews/missing', UserRole.ADMIN);

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Recenzia nu a fost găsită.');
  });
});
