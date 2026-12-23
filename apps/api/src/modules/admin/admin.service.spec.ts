import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DoctorApprovalStatus, updateDoctorStatusSchema } from '@medconnect/shared';
import { AdminService } from './admin.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), groupBy: jest.fn() },
  appointment: { count: jest.fn(), groupBy: jest.fn() },
  user: { groupBy: jest.fn() },
  doctorReview: { aggregate: jest.fn(), count: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
};

describe('AdminService', () => {
  let service: AdminService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [AdminService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(AdminService);
  });

  describe('getPendingDoctors', () => {
    it('only asks for PENDING doctors, oldest first', async () => {
      mockPrisma.doctorProfile.findMany.mockResolvedValue([]);

      await service.getPendingDoctors();

      const args = mockPrisma.doctorProfile.findMany.mock.calls[0][0];
      expect(args.where).toEqual({ approvalStatus: 'PENDING' });
      expect(args.orderBy).toEqual({ createdAt: 'asc' });
    });

    it('does not select the password hash', async () => {
      mockPrisma.doctorProfile.findMany.mockResolvedValue([]);

      await service.getPendingDoctors();

      const userSelect = mockPrisma.doctorProfile.findMany.mock.calls[0][0].select.user.select;
      expect(userSelect).not.toHaveProperty('passwordHash');
      expect(userSelect).toMatchObject({ firstName: true, lastName: true, email: true });
    });
  });

  describe('updateDoctorStatus', () => {
    it('throws NotFound for an unknown doctor', async () => {
      mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

      await expect(service.updateDoctorStatus('x', 'APPROVED' as DoctorApprovalStatus)).rejects.toThrow(NotFoundException);
      expect(mockPrisma.doctorProfile.update).not.toHaveBeenCalled();
    });

    it.each(['APPROVED', 'SUSPENDED'])('saves the status %s', async (status) => {
      mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });
      mockPrisma.doctorProfile.update.mockResolvedValue({ id: 'doc-1', approvalStatus: status });

      await service.updateDoctorStatus('doc-1', status as DoctorApprovalStatus);

      expect(mockPrisma.doctorProfile.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'doc-1' }, data: { approvalStatus: status } }),
      );
    });

    it('does not return the password hash', async () => {
      mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });
      mockPrisma.doctorProfile.update.mockResolvedValue({ id: 'doc-1' });

      await service.updateDoctorStatus('doc-1', 'APPROVED' as DoctorApprovalStatus);

      const select = mockPrisma.doctorProfile.update.mock.calls[0][0].select;
      expect(select.user.select).not.toHaveProperty('passwordHash');
    });
  });

  describe('getDashboardStats', () => {
    const rows = (key: string, counts: Record<string, number>) =>
      Object.entries(counts).map(([value, n]) => ({ [key]: value, _count: { _all: n } }));

    it('builds the counters and keeps the old flat fields', async () => {
      mockPrisma.user.groupBy.mockResolvedValue(rows('role', { PATIENT: 7, DOCTOR: 5, ADMIN: 1 }));
      mockPrisma.doctorProfile.groupBy.mockResolvedValue(
        rows('approvalStatus', { APPROVED: 3, PENDING: 1, SUSPENDED: 1 }),
      );
      mockPrisma.appointment.groupBy.mockResolvedValue(rows('status', { PENDING: 2, CONFIRMED: 4, COMPLETED: 3 }));
      // today, upcoming
      mockPrisma.appointment.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      mockPrisma.doctorReview.aggregate.mockResolvedValue({ _count: { _all: 4 }, _avg: { rating: 4.25 } });

      const stats = await service.getDashboardStats();

      expect(stats).toEqual({
        users: { total: 13, patients: 7, doctors: 5, admins: 1 },
        doctors: { approved: 3, pending: 1, suspended: 1 },
        appointments: {
          total: 9,
          upcoming: 5,
          byStatus: { PENDING: 2, CONFIRMED: 4, COMPLETED: 3, CANCELLED: 0, REJECTED: 0 },
        },
        reviews: { total: 4, averageRating: 4.25 },
        appointmentsToday: 2,
        totalUsers: 13,
        totalDoctors: 5,
        approvedDoctors: 3,
        pendingDoctors: 1,
      });
      expect(mockPrisma.user.groupBy.mock.calls[0][0].where).toEqual({ deletedAt: null });
      expect(mockPrisma.doctorProfile.groupBy.mock.calls[0][0].where).toEqual({ user: { deletedAt: null } });
    });

    it('returns zeros and a null average on an empty database', async () => {
      mockPrisma.user.groupBy.mockResolvedValue([]);
      mockPrisma.doctorProfile.groupBy.mockResolvedValue([]);
      mockPrisma.appointment.groupBy.mockResolvedValue([]);
      mockPrisma.appointment.count.mockResolvedValue(0);
      mockPrisma.doctorReview.aggregate.mockResolvedValue({ _count: { _all: 0 }, _avg: { rating: null } });

      const stats = await service.getDashboardStats();

      expect(stats.users).toEqual({ total: 0, patients: 0, doctors: 0, admins: 0 });
      expect(stats.appointments.total).toBe(0);
      expect(stats.reviews).toEqual({ total: 0, averageRating: null });
    });
  });

  describe('listReviews', () => {
    it('pages newest first and hides the patient last name and email', async () => {
      const createdAt = new Date('2026-12-01T10:00:00Z');
      mockPrisma.doctorReview.count.mockResolvedValue(21);
      mockPrisma.doctorReview.findMany.mockResolvedValue([
        {
          id: 'r-1',
          rating: 5,
          comment: null,
          createdAt,
          doctorId: 'd-1',
          doctor: { user: { firstName: 'Ana', lastName: 'Ionescu' } },
          patient: { firstName: 'Mihai', lastName: 'Popescu' },
        },
      ]);

      const result = await service.listReviews(3, 10);

      expect(result).toEqual({
        total: 21,
        page: 3,
        limit: 10,
        items: [
          { id: 'r-1', rating: 5, comment: null, createdAt, doctorId: 'd-1', doctorName: 'Ana Ionescu', patientName: 'Mihai P.' },
        ],
      });
      const args = mockPrisma.doctorReview.findMany.mock.calls[0][0];
      expect(args).toMatchObject({ skip: 20, take: 10 });
      expect(args.orderBy[0]).toEqual({ createdAt: 'desc' });
      expect(args.select.patient.select).toEqual({ firstName: true, lastName: true });
    });
  });

  describe('deleteReview', () => {
    it('deletes the review', async () => {
      mockPrisma.doctorReview.deleteMany.mockResolvedValue({ count: 1 });

      await expect(service.deleteReview('r-1')).resolves.toEqual({ deleted: true });
      expect(mockPrisma.doctorReview.deleteMany).toHaveBeenCalledWith({ where: { id: 'r-1' } });
    });

    it('throws NotFound for a missing review', async () => {
      mockPrisma.doctorReview.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.deleteReview('x')).rejects.toThrow(new NotFoundException('Recenzia nu a fost găsită.'));
    });
  });
});

describe('updateDoctorStatusSchema', () => {
  it('accepts APPROVED and SUSPENDED', () => {
    expect(updateDoctorStatusSchema.safeParse({ status: 'APPROVED' }).success).toBe(true);
    expect(updateDoctorStatusSchema.safeParse({ status: 'SUSPENDED' }).success).toBe(true);
  });

  it('rejects PENDING, unknown values and a missing status', () => {
    expect(updateDoctorStatusSchema.safeParse({ status: 'PENDING' }).success).toBe(false);
    expect(updateDoctorStatusSchema.safeParse({ status: 'BANNED' }).success).toBe(false);
    expect(updateDoctorStatusSchema.safeParse({}).success).toBe(false);
  });
});
