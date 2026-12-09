import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { leaveInputSchema, updateLeaveSchema } from '@medconnect/shared';
import { DoctorLeavesService } from './doctor-leaves.service';
import { PrismaService } from '../../database/prisma.service';

const tx = {
  $queryRaw: jest.fn(),
  doctorLeave: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
};
const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  doctorLeave: { findMany: jest.fn(), deleteMany: jest.fn() },
  $transaction: jest.fn(),
};

const d = (day: string) => new Date(`${day}T00:00:00Z`);
const leave = (id: string, start: string, end: string, reason: string | null = null) => ({
  id,
  doctorId: 'doc-1',
  startDate: d(start),
  endDate: d(end),
  reason,
});

const TODAY = '2026-12-07';

describe('DoctorLeavesService', () => {
  let service: DoctorLeavesService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });
    mockPrisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
    tx.doctorLeave.create.mockImplementation(async ({ data }) => ({ id: 'new', ...data }));
    tx.doctorLeave.update.mockImplementation(async ({ data }) => ({ id: 'l1', reason: null, ...data }));
    const module = await Test.createTestingModule({
      providers: [DoctorLeavesService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(DoctorLeavesService);
  });

  it('throws NotFound when the user has no doctor profile', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.list('x')).rejects.toThrow(NotFoundException);
  });

  it('list returns the dates as YYYY-MM-DD strings', async () => {
    mockPrisma.doctorLeave.findMany.mockResolvedValue([leave('l1', '2026-12-20', '2026-12-31', 'Holiday')]);

    await expect(service.list('user-1')).resolves.toEqual([
      { id: 'l1', startDate: '2026-12-20', endDate: '2026-12-31', reason: 'Holiday' },
    ]);
  });

  describe('create', () => {
    it('saves a leave and returns it with string dates', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(null);

      const result = await service.create('user-1', { startDate: '2026-12-20', endDate: '2026-12-31', reason: 'Holiday' }, TODAY);

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(result).toMatchObject({ startDate: '2026-12-20', endDate: '2026-12-31', reason: 'Holiday' });
    });

    it('refuses a leave that ended in the past, but allows one that ends today', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(null);

      await expect(service.create('user-1', { startDate: '2026-12-01', endDate: '2026-12-06' }, TODAY)).rejects.toThrow(BadRequestException);
      await expect(service.create('user-1', { startDate: '2026-12-01', endDate: '2026-12-07' }, TODAY)).resolves.toBeDefined();
    });

    it('refuses a leave that overlaps another one', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(leave('l9', '2026-12-25', '2027-01-05'));

      await expect(service.create('user-1', { startDate: '2026-12-20', endDate: '2026-12-26' }, TODAY)).rejects.toThrow(ConflictException);
      expect(tx.doctorLeave.create).not.toHaveBeenCalled();
    });

    it('asks the database for leaves that start before the new end and end after the new start', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(null);

      await service.create('user-1', { startDate: '2026-12-20', endDate: '2026-12-26' }, TODAY);

      expect(tx.doctorLeave.findFirst).toHaveBeenCalledWith({
        where: { doctorId: 'doc-1', startDate: { lte: d('2026-12-26') }, endDate: { gte: d('2026-12-20') } },
      });
    });
  });

  describe('update', () => {
    it('throws NotFound for a leave of someone else or an unknown one', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(null);

      await expect(service.update('user-1', 'l1', { endDate: '2026-12-31' }, TODAY)).rejects.toThrow(NotFoundException);
      expect(tx.doctorLeave.findFirst).toHaveBeenCalledWith({ where: { id: 'l1', doctorId: 'doc-1' } });
    });

    it('checks the final dates when only one of them changes', async () => {
      tx.doctorLeave.findFirst.mockResolvedValue(leave('l1', '2026-12-20', '2026-12-31'));

      await expect(service.update('user-1', 'l1', { startDate: '2027-01-10' }, TODAY)).rejects.toThrow(BadRequestException);
    });

    it('ignores the leave itself in the overlap check', async () => {
      // 1st call: the leave to change, 2nd call: the overlap query
      tx.doctorLeave.findFirst.mockResolvedValueOnce(leave('l1', '2026-12-20', '2026-12-31')).mockResolvedValueOnce(null);

      await service.update('user-1', 'l1', { endDate: '2027-01-02' }, TODAY);

      expect(tx.doctorLeave.findFirst.mock.calls[1][0].where.id).toEqual({ not: 'l1' });
    });

    it('refuses a change that overlaps another leave', async () => {
      tx.doctorLeave.findFirst
        .mockResolvedValueOnce(leave('l1', '2026-12-20', '2026-12-31'))
        .mockResolvedValueOnce(leave('l2', '2027-01-01', '2027-01-10'));

      await expect(service.update('user-1', 'l1', { endDate: '2027-01-02' }, TODAY)).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('deletes only a leave of the same doctor', async () => {
      mockPrisma.doctorLeave.deleteMany.mockResolvedValue({ count: 1 });

      await expect(service.remove('user-1', 'l1')).resolves.toEqual({ deleted: true });
      expect(mockPrisma.doctorLeave.deleteMany).toHaveBeenCalledWith({ where: { id: 'l1', doctorId: 'doc-1' } });
    });

    it('throws NotFound when nothing was deleted', async () => {
      mockPrisma.doctorLeave.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.remove('user-1', 'l1')).rejects.toThrow(NotFoundException);
    });
  });
});

describe('leave schemas', () => {
  const ok = { startDate: '2026-12-20', endDate: '2026-12-31' };

  it('accepts one day and a period', () => {
    expect(leaveInputSchema.safeParse({ startDate: '2026-12-20', endDate: '2026-12-20' }).success).toBe(true);
    expect(leaveInputSchema.safeParse({ ...ok, reason: 'Holiday' }).success).toBe(true);
  });

  it('rejects bad formats, impossible dates, a wrong order and unknown fields', () => {
    expect(leaveInputSchema.safeParse({ ...ok, startDate: '20-12-2026' }).success).toBe(false);
    expect(leaveInputSchema.safeParse({ ...ok, startDate: '2026-02-30' }).success).toBe(false);
    expect(leaveInputSchema.safeParse({ startDate: '2026-12-31', endDate: '2026-12-20' }).success).toBe(false);
    expect(leaveInputSchema.safeParse({ ...ok, reason: 'x'.repeat(201) }).success).toBe(false);
    expect(leaveInputSchema.safeParse({ ...ok, doctorId: 'x' }).success).toBe(false);
  });

  it('update needs at least one field', () => {
    expect(updateLeaveSchema.safeParse({}).success).toBe(false);
    expect(updateLeaveSchema.safeParse({ reason: null }).success).toBe(true);
  });
});
