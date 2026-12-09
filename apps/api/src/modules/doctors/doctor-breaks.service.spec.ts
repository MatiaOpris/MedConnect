import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { breakInputSchema, updateBreakSchema, DayOfWeek } from '@medconnect/shared';
import { DoctorBreaksService } from './doctor-breaks.service';
import { PrismaService } from '../../database/prisma.service';

const tx = {
  $queryRaw: jest.fn(),
  doctorBreak: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
};
const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  doctorBreak: { findMany: jest.fn(), deleteMany: jest.fn() },
  $transaction: jest.fn(),
};

const row = (id: string, dayOfWeek: string, startTime: string, endTime: string) => ({ id, doctorId: 'doc-1', dayOfWeek, startTime, endTime });

describe('DoctorBreaksService', () => {
  let service: DoctorBreaksService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });
    mockPrisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
    tx.doctorBreak.create.mockImplementation(async ({ data }) => ({ id: 'new', ...data }));
    tx.doctorBreak.update.mockImplementation(async ({ data }) => ({ id: 'b1', ...data }));
    const module = await Test.createTestingModule({
      providers: [DoctorBreaksService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(DoctorBreaksService);
  });

  it('throws NotFound when the user has no doctor profile', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.list('x')).rejects.toThrow(NotFoundException);
    await expect(service.create('x', { dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' })).rejects.toThrow(NotFoundException);
  });

  it('list sorts by weekday and start time', async () => {
    mockPrisma.doctorBreak.findMany.mockResolvedValue([
      row('1', 'WEDNESDAY', '12:00', '13:00'),
      row('2', 'MONDAY', '15:00', '15:30'),
      row('3', 'MONDAY', '12:00', '13:00'),
    ]);

    const result = await service.list('user-1');

    expect(result.map((b) => b.id)).toEqual(['3', '2', '1']);
  });

  describe('create', () => {
    it('saves a break and locks the doctor row first', async () => {
      tx.doctorBreak.findMany.mockResolvedValue([]);

      const result = await service.create('user-1', { dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' });

      expect(tx.$queryRaw).toHaveBeenCalled();
      expect(result).toMatchObject({ doctorId: 'doc-1', dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' });
    });

    it('refuses a break that overlaps another one on the same day', async () => {
      tx.doctorBreak.findMany.mockResolvedValue([row('1', 'MONDAY', '12:00', '13:00')]);

      await expect(service.create('user-1', { dayOfWeek: DayOfWeek.MONDAY, startTime: '12:30', endTime: '13:30' })).rejects.toThrow(ConflictException);
      expect(tx.doctorBreak.create).not.toHaveBeenCalled();
    });

    it('allows breaks that only touch (13:00 end, 13:00 start)', async () => {
      tx.doctorBreak.findMany.mockResolvedValue([row('1', 'MONDAY', '12:00', '13:00')]);

      await expect(service.create('user-1', { dayOfWeek: DayOfWeek.MONDAY, startTime: '13:00', endTime: '13:30' })).resolves.toBeDefined();
    });

    it('only looks at the breaks of the same day', async () => {
      tx.doctorBreak.findMany.mockResolvedValue([]);

      await service.create('user-1', { dayOfWeek: DayOfWeek.TUESDAY, startTime: '12:00', endTime: '13:00' });

      expect(tx.doctorBreak.findMany).toHaveBeenCalledWith({ where: { doctorId: 'doc-1', dayOfWeek: 'TUESDAY' } });
    });
  });

  describe('update', () => {
    it('throws NotFound for a break of someone else or an unknown one', async () => {
      tx.doctorBreak.findFirst.mockResolvedValue(null);

      await expect(service.update('user-1', 'b1', { endTime: '14:00' })).rejects.toThrow(NotFoundException);
      expect(tx.doctorBreak.findFirst).toHaveBeenCalledWith({ where: { id: 'b1', doctorId: 'doc-1' } });
    });

    it('checks the final times when only one of them changes', async () => {
      tx.doctorBreak.findFirst.mockResolvedValue(row('b1', 'MONDAY', '12:00', '13:00'));

      // new start 13:30 is after the old end 13:00
      await expect(service.update('user-1', 'b1', { startTime: '13:30' })).rejects.toThrow(BadRequestException);
    });

    it('ignores the break itself in the overlap check', async () => {
      tx.doctorBreak.findFirst.mockResolvedValue(row('b1', 'MONDAY', '12:00', '13:00'));
      tx.doctorBreak.findMany.mockResolvedValue([row('b1', 'MONDAY', '12:00', '13:00')]);

      await expect(service.update('user-1', 'b1', { endTime: '13:30' })).resolves.toMatchObject({ endTime: '13:30' });
    });

    it('refuses a change that overlaps another break', async () => {
      tx.doctorBreak.findFirst.mockResolvedValue(row('b1', 'MONDAY', '12:00', '13:00'));
      tx.doctorBreak.findMany.mockResolvedValue([row('b1', 'MONDAY', '12:00', '13:00'), row('b2', 'MONDAY', '14:00', '15:00')]);

      await expect(service.update('user-1', 'b1', { endTime: '14:30' })).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('deletes only a break of the same doctor', async () => {
      mockPrisma.doctorBreak.deleteMany.mockResolvedValue({ count: 1 });

      await expect(service.remove('user-1', 'b1')).resolves.toEqual({ deleted: true });
      expect(mockPrisma.doctorBreak.deleteMany).toHaveBeenCalledWith({ where: { id: 'b1', doctorId: 'doc-1' } });
    });

    it('throws NotFound when nothing was deleted', async () => {
      mockPrisma.doctorBreak.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.remove('user-1', 'b1')).rejects.toThrow(NotFoundException);
    });
  });
});

describe('break schemas', () => {
  const ok = { dayOfWeek: DayOfWeek.MONDAY, startTime: '12:00', endTime: '13:00' };

  it('accepts a valid break', () => {
    expect(breakInputSchema.safeParse(ok).success).toBe(true);
  });

  it('rejects an end before the start, bad times, minutes that are not a multiple of 5 and unknown fields', () => {
    expect(breakInputSchema.safeParse({ ...ok, endTime: '11:00' }).success).toBe(false);
    expect(breakInputSchema.safeParse({ ...ok, endTime: '12:00' }).success).toBe(false);
    expect(breakInputSchema.safeParse({ ...ok, startTime: '25:00' }).success).toBe(false);
    expect(breakInputSchema.safeParse({ ...ok, startTime: '12:03' }).success).toBe(false);
    expect(breakInputSchema.safeParse({ ...ok, dayOfWeek: 'FUNDAY' }).success).toBe(false);
    expect(breakInputSchema.safeParse({ ...ok, doctorId: 'x' }).success).toBe(false);
  });

  it('update needs at least one field', () => {
    expect(updateBreakSchema.safeParse({}).success).toBe(false);
    expect(updateBreakSchema.safeParse({ endTime: '14:00' }).success).toBe(true);
  });
});
