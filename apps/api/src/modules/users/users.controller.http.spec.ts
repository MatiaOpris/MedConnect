import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { UserRole } from '@medconnect/shared';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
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

describe('PUT /api/users/medical-record (HTTP)', () => {
  let app: INestApplication;
  const usersService = {};
  const medicalRecordsService = {
    updateOwn: jest.fn(async (patientId: string, data: object) => ({ patientId, ...data })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        { provide: UsersService, useValue: usersService },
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

  const put = (role: UserRole | undefined, body: unknown) => {
    const req = request(app.getHttpServer()).put('/api/users/medical-record');
    if (role) req.set('x-test-role', role);
    return req.send(body as object);
  };

  it('pacientul primește 200; textele sunt curățate și duplicatele eliminate', async () => {
    const res = await put(UserRole.PATIENT, {
      allergies: ['  Polen  ', 'Polen'],
      chronicConditions: [],
      currentMedications: ['Noliprel'],
    });

    expect(res.status).toBe(200);
    expect(medicalRecordsService.updateOwn).toHaveBeenCalledWith('user-1', {
      allergies: ['Polen'],
      chronicConditions: [],
      currentMedications: ['Noliprel'],
    });
  });

  it.each([UserRole.DOCTOR, UserRole.ADMIN])('rolul %s primește 403 și nu ajunge la serviciu', async (role) => {
    const res = await put(role, { allergies: [], chronicConditions: [], currentMedications: [] });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('PATIENT');
    expect(medicalRecordsService.updateOwn).not.toHaveBeenCalled();
  });

  it('cererea neautentificată primește 401', async () => {
    const res = await put(undefined, { allergies: [], chronicConditions: [], currentMedications: [] });

    expect(res.status).toBe(401);
    expect(medicalRecordsService.updateOwn).not.toHaveBeenCalled();
  });

  it.each([
    ['tip greșit pentru listă', { allergies: 'Polen', chronicConditions: [], currentMedications: [] }, 'allergies:'],
    ['element care nu e text', { allergies: [], chronicConditions: [42], currentMedications: [] }, 'chronicConditions.0: Elementele listei trebuie să fie text'],
    ['element gol după trim', { allergies: ['   '], chronicConditions: [], currentMedications: [] }, 'allergies.0: Elementele listei nu pot fi goale'],
    ['element prea lung', { allergies: ['a'.repeat(101)], chronicConditions: [], currentMedications: [] }, 'allergies.0: Un element poate avea maximum 100 de caractere'],
    ['prea multe elemente', { allergies: [], chronicConditions: [], currentMedications: Array.from({ length: 31 }, (_, i) => `med-${i}`) }, 'currentMedications: Lista poate avea maximum 30 de elemente'],
    ['câmp necunoscut', { allergies: [], chronicConditions: [], currentMedications: [], patientId: 'other-user' }, 'Unrecognized key(s)'],
  ])('respinge %s cu 400 și mesaj clar', async (_label, body, expectedFragment) => {
    const res = await put(UserRole.PATIENT, body);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain(expectedFragment);
    expect(medicalRecordsService.updateOwn).not.toHaveBeenCalled();
  });

  it('acceptă exact 30 de elemente a câte 100 de caractere', async () => {
    const items = Array.from({ length: 30 }, (_, i) => `${i}`.padEnd(100, 'x'));
    const res = await put(UserRole.PATIENT, { allergies: items, chronicConditions: [], currentMedications: [] });

    expect(res.status).toBe(200);
  });
});
