import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { createReviewSchema, reviewListQuerySchema } from './reviews.schema';
import { ReviewsService } from './reviews.service';

const APPOINTMENT_ID = '3f2b8c1e-6a4d-4e0a-9b57-0c1d2e3f4a5b';

describe('ReviewsService', () => {
  const prisma = {
    appointment: { findUnique: jest.fn() },
    doctorProfile: { findUnique: jest.fn() },
    doctorReview: { findUnique: jest.fn(), create: jest.fn(), aggregate: jest.fn(), findMany: jest.fn() },
  };
  const service = new ReviewsService(prisma as unknown as PrismaService);
  const input = { appointmentId: APPOINTMENT_ID, rating: 5, comment: 'Recomand' };
  const completed = { patientId: 'patient-1', doctorId: 'doctor-1', status: AppointmentStatus.COMPLETED };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.appointment.findUnique.mockResolvedValue(completed);
    prisma.doctorReview.findUnique.mockResolvedValue(null);
    prisma.doctorReview.create.mockResolvedValue({ id: 'review-1' });
  });

  describe('createReview', () => {
    const expectRejected = async (type: new (...args: any[]) => Error, message?: string) => {
      const promise = service.createReview('patient-1', input);
      await expect(promise).rejects.toBeInstanceOf(type);
      if (message) await expect(promise).rejects.toThrow(message);
    };

    it('creează recenzia cu medicul din programare', async () => {
      await expect(service.createReview('patient-1', input)).resolves.toEqual({ id: 'review-1' });
      expect(prisma.doctorReview.create.mock.calls[0][0].data).toEqual({
        ...input,
        patientId: 'patient-1',
        doctorId: 'doctor-1',
      });
    });

    it('salvează comentariul gol ca null', async () => {
      await service.createReview('patient-1', { ...input, comment: '' });
      expect(prisma.doctorReview.create.mock.calls[0][0].data.comment).toBeNull();
    });

    it('404 când programarea nu există', async () => {
      prisma.appointment.findUnique.mockResolvedValue(null);
      await expectRejected(NotFoundException);
      expect(prisma.doctorReview.create).not.toHaveBeenCalled();
    });

    it('403 pentru programarea altui pacient', async () => {
      prisma.appointment.findUnique.mockResolvedValue({ ...completed, patientId: 'patient-2' });
      await expectRejected(ForbiddenException);
      expect(prisma.doctorReview.create).not.toHaveBeenCalled();
    });

    it.each(Object.values(AppointmentStatus).filter((s) => s !== AppointmentStatus.COMPLETED))(
      '409 pentru o programare %s',
      async (status) => {
        prisma.appointment.findUnique.mockResolvedValue({ ...completed, status });
        await expectRejected(ConflictException, 'doar după finalizarea consultației');
        expect(prisma.doctorReview.create).not.toHaveBeenCalled();
      },
    );

    it('409 când programarea are deja o recenzie', async () => {
      prisma.doctorReview.findUnique.mockResolvedValue({ id: 'review-1' });
      await expectRejected(ConflictException, 'deja o recenzie');
      expect(prisma.doctorReview.create).not.toHaveBeenCalled();
    });

    it('409 când o cerere simultană a creat deja recenzia', async () => {
      prisma.doctorReview.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('duplicat', { code: 'P2002', clientVersion: 'test' }),
      );
      await expectRejected(ConflictException, 'deja o recenzie');
    });
  });

  describe('getDoctorReviews', () => {
    const createdAt = new Date('2026-12-01T10:00:00Z');

    beforeEach(() => {
      prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doctor-1' });
      prisma.doctorReview.aggregate.mockResolvedValue({ _avg: { rating: 13 / 3 }, _count: { _all: 3 } });
      prisma.doctorReview.findMany.mockResolvedValue([
        { id: 'r1', rating: 4, comment: null, createdAt, patient: { firstName: 'Ana', lastName: 'ștefan' } },
      ]);
    });

    it('întoarce media, numărul total, numele scurtat și paginarea', async () => {
      await expect(service.getDoctorReviews('doctor-1', { page: 2, limit: 2 })).resolves.toEqual({
        averageRating: 4.3,
        count: 3,
        data: [{ id: 'r1', rating: 4, comment: null, createdAt, patientName: 'Ana Ș.' }],
        meta: { total: 3, page: 2, limit: 2, totalPages: 2 },
      });
      expect(prisma.doctorReview.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 2, take: 2, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      );
    });

    it('media este null fără recenzii', async () => {
      prisma.doctorReview.aggregate.mockResolvedValue({ _avg: { rating: null }, _count: { _all: 0 } });
      prisma.doctorReview.findMany.mockResolvedValue([]);
      const result = await service.getDoctorReviews('doctor-1', { page: 1, limit: 10 });
      expect(result).toMatchObject({ averageRating: null, count: 0, data: [] });
    });

    it('404 pentru un medic inexistent', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue(null);
      await expect(service.getDoctorReviews('x', { page: 1, limit: 10 })).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});

describe('Schemele recenziilor', () => {
  const valid = { appointmentId: APPOINTMENT_ID, rating: 3 };

  it('acceptă cererea fără comentariu și taie spațiile din comentariu', () => {
    expect(createReviewSchema.parse(valid)).toEqual(valid);
    expect(createReviewSchema.parse({ ...valid, comment: '  bun  ' }).comment).toBe('bun');
    expect(createReviewSchema.safeParse({ ...valid, comment: 'a'.repeat(1000) }).success).toBe(true);
  });

  it.each([
    { rating: 0 },
    { rating: 6 },
    { rating: 4.5 },
    { rating: '5' },
    { rating: undefined },
    { appointmentId: 'abc' },
    { appointmentId: undefined },
    { comment: 'a'.repeat(1001) },
    { comment: 1 },
    { doctorId: APPOINTMENT_ID },
  ])('respinge %j', (change) => {
    expect(createReviewSchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });

  it('paginarea are valori implicite și limita maximă 50', () => {
    expect(reviewListQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(reviewListQuerySchema.parse({ page: '2', limit: '50' })).toEqual({ page: 2, limit: 50 });
    for (const query of [{ limit: '51' }, { limit: '0' }, { page: '0' }, { page: 'x' }]) {
      expect(reviewListQuerySchema.safeParse(query).success).toBe(false);
    }
  });
});
