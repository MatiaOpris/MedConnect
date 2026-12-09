import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '@medconnect/shared';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
import { DoctorPatientsController } from './doctor-patients.controller';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';

/** Doar autentificarea e falsă: rolul vine din `x-test-role`, RolesGuard e cel real. */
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

describe('Dosar medical pacient pentru medic (HTTP)', () => {
  let app: INestApplication;
  const url = '/api/doctors/patients/p-1/medical-record';

  const view = {
    patientId: 'p-1',
    patient: { firstName: 'Ana', lastName: 'Pop' },
    allergies: ['Polen'],
    chronicConditions: [],
    currentMedications: [],
    updatedAt: null,
  };
  const medicalRecordsService = { getForViewer: jest.fn() };
  const doctorsService = {
    searchDoctors: jest.fn().mockResolvedValue([]),
    getDoctorProfile: jest.fn().mockResolvedValue({ id: 'some-id' }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [DoctorsController, DoctorPatientsController],
      providers: [
        { provide: DoctorsService, useValue: doctorsService },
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
    medicalRecordsService.getForViewer.mockResolvedValue(view);
    doctorsService.searchDoctors.mockResolvedValue([]);
    doctorsService.getDoctorProfile.mockResolvedValue({ id: 'some-id' });
  });

  it('cererea fără sesiune primește 401', async () => {
    const res = await request(app.getHttpServer()).get(url);
    expect(res.status).toBe(401);
    expect(medicalRecordsService.getForViewer).not.toHaveBeenCalled();
  });

  it.each([UserRole.PATIENT, UserRole.ADMIN])('%s primește 403 fără apel la serviciu', async (role) => {
    const res = await request(app.getHttpServer()).get(url).set('x-test-role', role);
    expect(res.status).toBe(403);
    expect(medicalRecordsService.getForViewer).not.toHaveBeenCalled();
  });

  it('medicul primește 200 și serviciul e apelat cu medicul conectat', async () => {
    const res = await request(app.getHttpServer()).get(url).set('x-test-role', UserRole.DOCTOR);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(view);
    expect(medicalRecordsService.getForViewer).toHaveBeenCalledWith({ id: 'user-1', role: UserRole.DOCTOR }, 'p-1');
  });

  it('un patientId malformat trece prin serviciu, fără 500', async () => {
    medicalRecordsService.getForViewer.mockRejectedValue(new ForbiddenException('Nu ai acces'));
    const res = await request(app.getHttpServer())
      .get('/api/doctors/patients/not-a-uuid!/medical-record')
      .set('x-test-role', UserRole.DOCTOR);
    expect(res.status).toBe(403);
    expect(medicalRecordsService.getForViewer).toHaveBeenCalledWith(
      { id: 'user-1', role: UserRole.DOCTOR },
      'not-a-uuid!',
    );
  });

  it('403 din serviciu ajunge neschimbat la client', async () => {
    medicalRecordsService.getForViewer.mockRejectedValue(new ForbiddenException('Nu ai acces'));
    const res = await request(app.getHttpServer()).get(url).set('x-test-role', UserRole.DOCTOR);
    expect(res.status).toBe(403);
    expect(res.body.statusCode).toBe(403);
    expect(res.body.message).toBe('Nu ai acces');
  });

  it('404 din serviciu ajunge neschimbat la client', async () => {
    medicalRecordsService.getForViewer.mockRejectedValue(new NotFoundException('Pacient inexistent'));
    const res = await request(app.getHttpServer()).get(url).set('x-test-role', UserRole.DOCTOR);
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Pacient inexistent');
  });

  describe('regresie rutare /doctors', () => {
    it('GET /api/doctors/some-id ajunge la getDoctorProfile', async () => {
      const res = await request(app.getHttpServer()).get('/api/doctors/some-id');
      expect(res.status).toBe(200);
      expect(doctorsService.getDoctorProfile).toHaveBeenCalledWith('some-id');
      expect(medicalRecordsService.getForViewer).not.toHaveBeenCalled();
    });

    it('GET /api/doctors/search ajunge la searchDoctors', async () => {
      const res = await request(app.getHttpServer()).get('/api/doctors/search');
      expect(res.status).toBe(200);
      expect(doctorsService.searchDoctors).toHaveBeenCalledTimes(1);
    });

    it('GET /api/doctors/patients (fără sufix) ajunge tot la getDoctorProfile, fără sesiune', async () => {
      const res = await request(app.getHttpServer()).get('/api/doctors/patients');
      expect(res.status).toBe(200);
      expect(doctorsService.getDoctorProfile).toHaveBeenCalledWith('patients');
    });
  });
});
