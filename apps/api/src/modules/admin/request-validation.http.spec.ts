import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DoctorApprovalStatus, UserRole } from '@medconnect/shared';
import { AiController } from '../ai/ai.controller';
import { AiService } from '../ai/ai.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { SpecialtiesController } from '../specialties/specialties.controller';
import { SpecialtiesService } from '../specialties/specialties.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';

/** Autentificare falsă: rolul vine din headerul `x-test-role`; RolesGuard rămâne cel real. */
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

describe('Validarea cererilor pentru AI, admin și specialități (HTTP)', () => {
  let app: INestApplication;

  const aiService = {
    triageSymptoms: jest.fn().mockResolvedValue({ suggestedSpecialty: { name: 'Cardiologie' } }),
    summarizeConsultation: jest.fn().mockResolvedValue({ summary: 'ok' }),
  };
  const adminService = {
    getPendingDoctors: jest.fn(),
    getDashboardStats: jest.fn(),
    updateDoctorStatus: jest.fn(),
  };
  const specialtiesService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [AiController, AdminController, SpecialtiesController],
      providers: [
        { provide: AiService, useValue: aiService },
        { provide: AdminService, useValue: adminService },
        { provide: SpecialtiesService, useValue: specialtiesService },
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

  const server = () => app.getHttpServer();

  describe('/api/ai', () => {
    it.each(['/api/ai/triage', '/api/ai/summarize'])('cererea neautentificată pe %s primește 401', async (url) => {
      const res = await request(server()).post(url).send({});

      expect(res.status).toBe(401);
      expect(aiService.triageSymptoms).not.toHaveBeenCalled();
      expect(aiService.summarizeConsultation).not.toHaveBeenCalled();
    });

    it('pacientul face triajul (200), medicul primește 403', async () => {
      const body = { symptomsDescription: 'Palpitații și dureri în piept de două zile' };

      expect((await request(server()).post('/api/ai/triage').set('x-test-role', UserRole.PATIENT).send(body)).status).toBe(201);
      expect((await request(server()).post('/api/ai/triage').set('x-test-role', UserRole.DOCTOR).send(body)).status).toBe(403);
      expect(aiService.triageSymptoms).toHaveBeenCalledTimes(1);
    });

    it('triajul cu descriere prea scurtă primește 400', async () => {
      const res = await request(server()).post('/api/ai/triage').set('x-test-role', UserRole.PATIENT).send({ symptomsDescription: 'tuse' });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Descrieți simptomele în cel puțin 10 caractere');
    });

    it('medicul obține sumarul cu textele curățate; pacientul primește 403', async () => {
      const body = { diagnosis: '  hipertensiune  ', recommendations: 'dietă hiposodată' };

      const ok = await request(server()).post('/api/ai/summarize').set('x-test-role', UserRole.DOCTOR).send(body);
      expect(ok.status).toBe(201);
      expect(aiService.summarizeConsultation).toHaveBeenCalledWith('hipertensiune', 'dietă hiposodată');

      const forbidden = await request(server()).post('/api/ai/summarize').set('x-test-role', UserRole.PATIENT).send(body);
      expect(forbidden.status).toBe(403);
    });

    it.each([
      [{ recommendations: 'repaus' }, 'Diagnosticul este obligatoriu.'],
      [{ diagnosis: '   ', recommendations: 'repaus' }, 'Diagnosticul este obligatoriu.'],
      [{ diagnosis: 'gripă', recommendations: 42 }, 'Recomandările trebuie să fie text.'],
      [{ diagnosis: 'a'.repeat(2001), recommendations: 'repaus' }, 'Diagnosticul poate avea cel mult 2000 de caractere.'],
      [{ diagnosis: 'gripă', recommendations: 'repaus', patientName: 'Ana' }, 'Cererea conține câmpuri nepermise.'],
    ])('sumarul respinge %j cu 400', async (body, message) => {
      const res = await request(server()).post('/api/ai/summarize').set('x-test-role', UserRole.DOCTOR).send(body);

      expect(res.status).toBe(400);
      expect(res.body.message).toContain(message);
      expect(aiService.summarizeConsultation).not.toHaveBeenCalled();
    });
  });

  describe('PATCH /api/admin/doctors/:id/status', () => {
    const patch = (body: object) =>
      request(server()).patch('/api/admin/doctors/doctor-1/status').set('x-test-role', UserRole.ADMIN).send(body);

    it.each([{}, { status: 'DELETED' }, { status: 'approved' }, { status: 1 }])('respinge %j cu 400', async (body) => {
      const res = await patch(body);

      expect(res.status).toBe(400);
      expect(res.body.message[0]).toContain('Statusul trebuie să fie unul dintre: PENDING, APPROVED, SUSPENDED.');
      expect(adminService.updateDoctorStatus).not.toHaveBeenCalled();
    });

    it('acceptă un status valid', async () => {
      adminService.updateDoctorStatus.mockResolvedValue({ id: 'doctor-1', approvalStatus: 'APPROVED' });

      const res = await patch({ status: DoctorApprovalStatus.APPROVED });

      expect(res.status).toBe(200);
      expect(adminService.updateDoctorStatus).toHaveBeenCalledWith('doctor-1', 'APPROVED');
    });

    it('medicul inexistent primește 404', async () => {
      adminService.updateDoctorStatus.mockRejectedValue(new NotFoundException('Medicul nu a fost găsit.'));

      const res = await patch({ status: DoctorApprovalStatus.SUSPENDED });

      expect(res.status).toBe(404);
      expect(res.body.message).toBe('Medicul nu a fost găsit.');
    });
  });

  describe('POST /api/specialties', () => {
    const post = (body: object) => request(server()).post('/api/specialties').set('x-test-role', UserRole.ADMIN).send(body);

    it('creează specialitatea cu datele curățate', async () => {
      specialtiesService.create.mockResolvedValue({ id: 's-1', name: 'Urologie' });

      const res = await post({ name: '  Urologie ', description: ' Aparat urinar ' });

      expect(res.status).toBe(201);
      expect(specialtiesService.create).toHaveBeenCalledWith('Urologie', 'Aparat urinar');
    });

    it.each([
      [{}, 'Numele specialității este obligatoriu.'],
      [{ name: ' U ' }, 'Numele specialității trebuie să aibă cel puțin 2 caractere.'],
      [{ name: 'U'.repeat(101) }, 'Numele specialității poate avea cel mult 100 de caractere.'],
      [{ name: 'Urologie', description: 'd'.repeat(501) }, 'Descrierea poate avea cel mult 500 de caractere.'],
      [{ name: 'Urologie', id: 'forced-id' }, 'Specialitatea conține câmpuri nepermise.'],
    ])('respinge %j cu 400', async (body, message) => {
      const res = await post(body);

      expect(res.status).toBe(400);
      expect(res.body.message).toContain(message);
      expect(specialtiesService.create).not.toHaveBeenCalled();
    });

    it('numele duplicat primește 409', async () => {
      specialtiesService.create.mockRejectedValue({ code: 'P2002', meta: { target: ['name'] } });

      const res = await post({ name: 'Cardiologie' });

      expect(res.status).toBe(409);
    });

    it('doar adminul poate crea specialități', async () => {
      const res = await request(server()).post('/api/specialties').set('x-test-role', UserRole.DOCTOR).send({ name: 'Urologie' });

      expect(res.status).toBe(403);
    });
  });
});
