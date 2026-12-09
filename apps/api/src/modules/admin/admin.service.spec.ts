import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DoctorApprovalStatus, updateDoctorStatusSchema } from '@medconnect/shared';
import { AdminService } from './admin.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), count: jest.fn() },
  appointment: { count: jest.fn() },
  user: { count: jest.fn() },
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
    it('counts pending doctors directly, suspended ones are not pending', async () => {
      mockPrisma.appointment.count.mockResolvedValue(2);
      mockPrisma.user.count.mockResolvedValue(10);
      // total, approved, pending (a suspended doctor is in the total only)
      mockPrisma.doctorProfile.count.mockResolvedValueOnce(5).mockResolvedValueOnce(3).mockResolvedValueOnce(1);

      const stats = await service.getDashboardStats();

      expect(stats).toEqual({ appointmentsToday: 2, totalUsers: 10, totalDoctors: 5, approvedDoctors: 3, pendingDoctors: 1 });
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
