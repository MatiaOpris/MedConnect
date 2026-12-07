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
  const usersService = {
    updateMedicalRecord: jest.fn(async (patientId: string, data: object) => ({ patientId, ...data })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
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

  it('pacientul primește 200; textele sunt curățate și câmpurile lipsă devin liste goale', async () => {
    const res = await put(UserRole.PATIENT, { allergies: ['  Polen  '], currentMedications: ['Noliprel'] });

    expect(res.status).toBe(200);
    expect(usersService.updateMedicalRecord).toHaveBeenCalledWith('user-1', {
      allergies: ['Polen'],
      chronicConditions: [],
      currentMedications: ['Noliprel'],
    });
  });

  it.each([UserRole.DOCTOR, UserRole.ADMIN])('rolul %s primește 403 și nu ajunge la serviciu', async (role) => {
    const res = await put(role, { allergies: [] });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('PATIENT');
    expect(usersService.updateMedicalRecord).not.toHaveBeenCalled();
  });

  it('cererea neautentificată primește 401', async () => {
    const res = await put(undefined, { allergies: [] });

    expect(res.status).toBe(401);
    expect(usersService.updateMedicalRecord).not.toHaveBeenCalled();
  });

  it.each([
    ['tip greșit pentru listă', { allergies: 'Polen' }, 'Alergii: trebuie să fie o listă.'],
    ['element care nu e text', { chronicConditions: [42] }, 'Afecțiuni cronice: fiecare element trebuie să fie text.'],
    ['element gol după trim', { allergies: ['   '] }, 'Alergii: elementele nu pot fi goale.'],
    ['element prea lung', { allergies: ['a'.repeat(201)] }, 'Alergii: fiecare element poate avea cel mult 200 de caractere.'],
    ['prea multe elemente', { currentMedications: Array.from({ length: 51 }, (_, i) => `med-${i}`) }, 'Medicație curentă: sunt permise cel mult 50 de elemente.'],
    ['câmp necunoscut', { allergies: [], patientId: 'other-user' }, 'Dosarul medical conține câmpuri nepermise.'],
    ['body care nu e obiect', ['Polen'], 'Dosarul medical trebuie trimis ca obiect JSON.'],
  ])('respinge %s cu 400 și mesaj clar', async (_label, body, expectedMessage) => {
    const res = await put(UserRole.PATIENT, body);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain(expectedMessage);
    expect(usersService.updateMedicalRecord).not.toHaveBeenCalled();
  });

  it('acceptă exact 50 de elemente a câte 200 de caractere', async () => {
    const items = Array.from({ length: 50 }, (_, i) => `${i}`.padEnd(200, 'x'));
    const res = await put(UserRole.PATIENT, { allergies: items });

    expect(res.status).toBe(200);
  });
});
