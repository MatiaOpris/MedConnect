import { randomUUID } from 'node:crypto';
import { CanActivate, ExecutionContext, INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, ConsultationType, PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DatabaseModule } from '../../database/database.module';
import { PrismaService } from '../../database/prisma.service';
import { ReviewsModule } from './reviews.module';

/** Recenziile pe PostgreSQL real, prin HTTP. Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1. */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

const prisma = new PrismaClient();

class FakeJwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const id = req.headers['x-test-user'];
    if (!id) throw new UnauthorizedException();
    req.user = { id, role: Role.PATIENT };
    return true;
  }
}

describeDb('Recenzii medici (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);
  let app: INestApplication;
  let specialtyId: string;
  let patientId: string;
  let doctorId: string;
  let completedId: string;
  let confirmedId: string;

  const mkUser = (label: string, role: Role) =>
    prisma.user.create({
      data: {
        email: `${label.toLowerCase()}-${runId}@test.invalid`,
        passwordHash: 'x',
        firstName: label,
        lastName: 'Test',
        role,
      },
    });
  const mkAppointment = async (status: AppointmentStatus, day: number) => {
    const start = new Date(Date.UTC(2031, 0, day, 9));
    const appointment = await prisma.appointment.create({
      data: {
        patientId,
        doctorId,
        specialtyId,
        type: ConsultationType.IN_PERSON,
        status,
        startTime: start,
        endTime: new Date(start.getTime() + 30 * 60_000),
        price: 100,
      },
    });
    return appointment.id;
  };
  const post = (appointmentId: string) =>
    request(app.getHttpServer())
      .post('/api/reviews')
      .set('x-test-user', patientId)
      .send({ appointmentId, rating: 4, comment: ' Recomand ' });
  const list = () => request(app.getHttpServer()).get(`/api/doctors/${doctorId}/reviews`);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [DatabaseModule, ReviewsModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideGuard(JwtAuthGuard)
      .useClass(FakeJwtAuthGuard)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    specialtyId = (await prisma.specialty.create({ data: { name: `Spec-${runId}` } })).id;
    patientId = (await mkUser('Pacient', Role.PATIENT)).id;
    const doctor = await mkUser('Medic', Role.DOCTOR);
    doctorId = (await prisma.doctorProfile.create({ data: { userId: doctor.id, clinicName: `Clinic ${runId}` } })).id;
    completedId = await mkAppointment(AppointmentStatus.COMPLETED, 10);
    confirmedId = await mkAppointment(AppointmentStatus.CONFIRMED, 11);
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    if (specialtyId) await prisma.specialty.deleteMany({ where: { id: specialtyId } });
    await prisma.$disconnect();
  });

  it('respinge programarea nefinalizată', async () => {
    expect((await post(confirmedId)).status).toBe(409);
  });

  it('acceptă o singură recenzie, chiar și la cereri simultane', async () => {
    const results = await Promise.all([post(completedId), post(completedId)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await prisma.doctorReview.count({ where: { appointmentId: completedId } })).toBe(1);
  });

  it('listează recenzia fără datele pacientului', async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ averageRating: 4, count: 1 });
    expect(res.body.data).toEqual([
      {
        id: expect.any(String),
        rating: 4,
        comment: 'Recomand',
        createdAt: expect.any(String),
        patientName: 'Pacient T.',
      },
    ]);
    expect(JSON.stringify(res.body)).not.toContain(patientId);
  });

  it('șterge recenzia odată cu programarea', async () => {
    await prisma.appointment.delete({ where: { id: completedId } });
    expect((await list()).body.count).toBe(0);
  });
});
