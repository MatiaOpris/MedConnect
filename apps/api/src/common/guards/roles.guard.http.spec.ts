import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '@medconnect/shared';
import { AdminController } from '../../modules/admin/admin.controller';
import { AdminService } from '../../modules/admin/admin.service';
import { DoctorsController } from '../../modules/doctors/doctors.controller';
import { DoctorsService } from '../../modules/doctors/doctors.service';
import { WeeklyScheduleController } from '../../modules/doctors/weekly-schedule.controller';
import { WeeklyScheduleService } from '../../modules/doctors/weekly-schedule.service';
import { UsersController } from '../../modules/users/users.controller';
import { UsersService } from '../../modules/users/users.service';
import { MedicalRecordsService } from '../../modules/medical-records/medical-records.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { HttpExceptionFilter } from '../filters/http-exception.filter';

/**
 * Înlocuiește doar autentificarea JWT: rolul vine din headerul `x-test-role`.
 * RolesGuard rămâne cel real, deci testul verifică decoratorul @Roles de la cap la coadă.
 */
class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const role = req.headers['x-test-role'];
    if (!role) {
      throw new UnauthorizedException();
    }
    req.user = { id: 'user-1', email: 'user@example.com', role };
    return true;
  }
}

describe('Acces pe roluri (HTTP)', () => {
  let app: INestApplication;

  const adminService = {
    getPendingDoctors: jest.fn().mockResolvedValue([]),
    updateDoctorStatus: jest.fn().mockResolvedValue({ ok: true }),
    getDashboardStats: jest.fn().mockResolvedValue({ users: 0 }),
  };
  const doctorsService = {
    searchDoctors: jest.fn().mockResolvedValue([]),
    getDoctorProfile: jest.fn().mockResolvedValue({}),
  };
  const weeklyScheduleService = {
    get: jest.fn().mockResolvedValue([]),
    replace: jest.fn().mockResolvedValue([]),
  };

  const medicalRecordsService = {
    getForViewer: jest.fn().mockResolvedValue({ patientId: 'user-1' }),
    updateOwn: jest.fn().mockResolvedValue({ patientId: 'user-1' }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController, DoctorsController, WeeklyScheduleController, UsersController],
      providers: [
        { provide: AdminService, useValue: adminService },
        { provide: DoctorsService, useValue: doctorsService },
        { provide: WeeklyScheduleService, useValue: weeklyScheduleService },
        { provide: UsersService, useValue: {} },
        { provide: MedicalRecordsService, useValue: medicalRecordsService },
      ],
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
    jest.clearAllMocks();
  });

  describe('endpointuri de admin', () => {
    const adminRoutes: Array<['get' | 'patch', string]> = [
      ['get', '/api/admin/pending-doctors'],
      ['get', '/api/admin/dashboard/stats'],
      ['patch', '/api/admin/doctors/doctor-1/status'],
    ];

    it.each(adminRoutes)('pacientul primește 403 pe %s %s', async (method, url) => {
      const res = await request(app.getHttpServer())[method](url).set('x-test-role', UserRole.PATIENT);

      expect(res.status).toBe(403);
      expect(res.body.statusCode).toBe(403);
      expect(res.body.message).toContain('ADMIN');
    });

    it.each(adminRoutes)('medicul primește 403 pe %s %s', async (method, url) => {
      const res = await request(app.getHttpServer())[method](url).set('x-test-role', UserRole.DOCTOR);

      expect(res.status).toBe(403);
    });

    it('nu apelează serviciul când accesul este refuzat', async () => {
      await request(app.getHttpServer())
        .get('/api/admin/pending-doctors')
        .set('x-test-role', UserRole.PATIENT);

      expect(adminService.getPendingDoctors).not.toHaveBeenCalled();
    });

    it('adminul primește 200 pe endpointul de admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/pending-doctors')
        .set('x-test-role', UserRole.ADMIN);

      expect(res.status).toBe(200);
      expect(adminService.getPendingDoctors).toHaveBeenCalledTimes(1);
    });

    it('cererea neautentificată primește 401 și nu ajunge la serviciu', async () => {
      const res = await request(app.getHttpServer()).get('/api/admin/pending-doctors');

      expect(res.status).toBe(401);
      expect(adminService.getPendingDoctors).not.toHaveBeenCalled();
    });
  });

  describe('endpointuri de medic', () => {
    it('pacientul primește 403 pe PUT /api/doctors/me/weekly-schedule', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/doctors/me/weekly-schedule')
        .set('x-test-role', UserRole.PATIENT)
        .send({ slots: [] });

      expect(res.status).toBe(403);
      expect(weeklyScheduleService.replace).not.toHaveBeenCalled();
    });

    it('endpointul public de căutare nu cere rol', async () => {
      const res = await request(app.getHttpServer()).get('/api/doctors/search');

      expect(res.status).not.toBe(403);
      expect(res.status).not.toBe(401);
    });
  });

  describe('dosar medical propriu', () => {
    const validBody = { allergies: ['Polen'], chronicConditions: [], currentMedications: [] };
    const routes: Array<['get' | 'put', string]> = [
      ['get', '/api/users/medical-record'],
      ['put', '/api/users/medical-record'],
    ];

    it.each(routes)('cererea fără sesiune primește 401 pe %s %s', async (method, url) => {
      const res = await request(app.getHttpServer())[method](url).send(validBody);
      expect(res.status).toBe(401);
    });

    it.each(routes)('medicul primește 403 pe %s %s', async (method, url) => {
      const res = await request(app.getHttpServer())[method](url).set('x-test-role', UserRole.DOCTOR).send(validBody);
      expect(res.status).toBe(403);
    });

    it.each(routes)('adminul primește 403 pe %s %s', async (method, url) => {
      const res = await request(app.getHttpServer())[method](url).set('x-test-role', UserRole.ADMIN).send(validBody);
      expect(res.status).toBe(403);
    });

    it('rolurile refuzate nu ajung la serviciu', () => {
      expect(medicalRecordsService.getForViewer).not.toHaveBeenCalled();
      expect(medicalRecordsService.updateOwn).not.toHaveBeenCalled();
    });

    it('pacientul primește 200 pe GET și PUT', async () => {
      const get = await request(app.getHttpServer()).get('/api/users/medical-record').set('x-test-role', UserRole.PATIENT);
      expect(get.status).toBe(200);
      const put = await request(app.getHttpServer())
        .put('/api/users/medical-record')
        .set('x-test-role', UserRole.PATIENT)
        .send(validBody);
      expect(put.status).toBe(200);
      expect(medicalRecordsService.updateOwn).toHaveBeenCalledWith('user-1', validBody);
    });

    it('PUT cu câmpuri necunoscute primește 400', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/users/medical-record')
        .set('x-test-role', UserRole.PATIENT)
        .send({ ...validBody, extra: 1 });
      expect(res.status).toBe(400);
    });
  });
});
