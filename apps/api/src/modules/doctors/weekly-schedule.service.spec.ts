import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { DayOfWeek } from '@prisma/client';
import { DayOfWeek as SharedDayOfWeek } from '@medconnect/shared';
import { WeeklyScheduleService } from './weekly-schedule.service';
import { PrismaService } from '../../database/prisma.service';

const tx = {
  $queryRaw: jest.fn(),
  weeklySchedule: { deleteMany: jest.fn(), createMany: jest.fn(), findMany: jest.fn() },
};
const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  weeklySchedule: { findMany: jest.fn() },
  $transaction: jest.fn(),
};

const row = (dayOfWeek: DayOfWeek, startTime: string, endTime: string) => ({
  id: `${dayOfWeek}-${startTime}`,
  doctorId: 'doctor-1',
  dayOfWeek,
  startTime,
  endTime,
  isBreak: false,
});

describe('WeeklyScheduleService', () => {
  let service: WeeklyScheduleService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doctor-1' });
    mockPrisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));

    const module: TestingModule = await Test.createTestingModule({
      providers: [WeeklyScheduleService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(WeeklyScheduleService);
  });

  it('aruncă NotFoundException fără profil de medic (get și replace)', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.get('user-x')).rejects.toThrow(NotFoundException);
    await expect(service.replace('user-x', { slots: [] })).rejects.toThrow(NotFoundException);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('get sortează luni → duminică, apoi după ora de început', async () => {
    mockPrisma.weeklySchedule.findMany.mockResolvedValue([
      row(DayOfWeek.WEDNESDAY, '08:00', '12:00'),
      row(DayOfWeek.SUNDAY, '09:00', '10:00'),
      row(DayOfWeek.MONDAY, '14:00', '18:00'),
      row(DayOfWeek.MONDAY, '08:00', '12:00'),
    ]);

    const result = await service.get('user-1');

    expect(result.map((s) => `${s.dayOfWeek} ${s.startTime}`)).toEqual([
      'MONDAY 08:00',
      'MONDAY 14:00',
      'WEDNESDAY 08:00',
      'SUNDAY 09:00',
    ]);
    expect(mockPrisma.weeklySchedule.findMany).toHaveBeenCalledWith({
      where: { doctorId: 'doctor-1', isBreak: false },
    });
  });

  it('replace șterge tot și recreează, într-o singură tranzacție', async () => {
    tx.weeklySchedule.findMany.mockResolvedValue([
      row(DayOfWeek.TUESDAY, '10:00', '12:00'),
      row(DayOfWeek.MONDAY, '08:00', '12:00'),
    ]);

    const result = await service.replace('user-1', {
      slots: [
        { dayOfWeek: SharedDayOfWeek.MONDAY, startTime: '08:00', endTime: '12:00' },
        { dayOfWeek: SharedDayOfWeek.TUESDAY, startTime: '10:00', endTime: '12:00' },
      ],
    });

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(tx.weeklySchedule.deleteMany).toHaveBeenCalledWith({ where: { doctorId: 'doctor-1' } });
    expect(tx.weeklySchedule.createMany).toHaveBeenCalledWith({
      data: [
        { doctorId: 'doctor-1', dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '12:00' },
        { doctorId: 'doctor-1', dayOfWeek: 'TUESDAY', startTime: '10:00', endTime: '12:00' },
      ],
    });
    expect(result.map((s) => s.dayOfWeek)).toEqual(['MONDAY', 'TUESDAY']);
  });

  it('replace cu program gol șterge tot și nu creează nimic', async () => {
    tx.weeklySchedule.findMany.mockResolvedValue([]);

    const result = await service.replace('user-1', { slots: [] });

    expect(tx.weeklySchedule.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.weeklySchedule.createMany).toHaveBeenCalledWith({ data: [] });
    expect(result).toEqual([]);
  });

  it('replace blochează profilul medicului (FOR UPDATE) înainte de a șterge', async () => {
    const order: string[] = [];
    tx.$queryRaw.mockImplementation((strings: TemplateStringsArray, ...values: unknown[]) => {
      order.push('lock');
      expect(strings.join('?')).toMatch(/FROM doctor_profiles WHERE id = \? FOR UPDATE/);
      expect(values).toEqual(['doctor-1']);
    });
    tx.weeklySchedule.deleteMany.mockImplementation(() => order.push('delete'));
    tx.weeklySchedule.createMany.mockImplementation(() => order.push('create'));
    tx.weeklySchedule.findMany.mockResolvedValue([]);

    await service.replace('user-1', { slots: [] });

    expect(order).toEqual(['lock', 'delete', 'create']);
  });

  it('replace propagă eroarea din tranzacție (rollback-ul rămâne în grija Prisma)', async () => {
    tx.weeklySchedule.createMany.mockRejectedValue(new Error('db down'));

    await expect(
      service.replace('user-1', {
        slots: [{ dayOfWeek: SharedDayOfWeek.MONDAY, startTime: '08:00', endTime: '12:00' }],
      }),
    ).rejects.toThrow('db down');
    expect(tx.weeklySchedule.findMany).not.toHaveBeenCalled();
  });
});
