import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { availabilityQuerySchema, ConsultationType } from '@medconnect/shared';
import { AvailabilityService } from './availability.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  appointment: { findMany: jest.fn() },
  doctorLeave: { findMany: jest.fn() },
};

const doctor = (overrides = {}) => ({
  id: 'doc-1',
  approvalStatus: 'APPROVED',
  weeklySchedules: [{ dayOfWeek: 'MONDAY', startTime: '08:00', endTime: '09:00', isBreak: false }],
  consultationTypes: [{ type: 'ONLINE', durationMinutes: 20 }],
  breaks: [],
  ...overrides,
});

// Monday in the far future, so the "past slots" rule never removes anything
const query = { from: '2099-01-05', to: '2099-01-05', type: ConsultationType.ONLINE };

describe('AvailabilityService', () => {
  let service: AvailabilityService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.appointment.findMany.mockResolvedValue([]);
    mockPrisma.doctorLeave.findMany.mockResolvedValue([]);
    const module = await Test.createTestingModule({
      providers: [AvailabilityService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(AvailabilityService);
  });

  it('throws NotFound for an unknown doctor', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.getAvailability('x', query)).rejects.toThrow(NotFoundException);
  });

  it('throws NotFound for a doctor that is not approved', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor({ approvalStatus: 'PENDING' }));

    await expect(service.getAvailability('doc-1', query)).rejects.toThrow(NotFoundException);
  });

  it('uses the duration of the requested consultation type', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor());

    const result = await service.getAvailability('doc-1', query);

    expect(result.durationMinutes).toBe(20);
    expect(result.slots).toHaveLength(3); // 08:00-09:00 in 20 minute slots
  });

  it('falls back to 30 minutes when the type is not configured', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor());

    const result = await service.getAvailability('doc-1', { ...query, type: ConsultationType.IN_PERSON });

    expect(result.durationMinutes).toBe(30);
    expect(result.slots).toHaveLength(2);
  });

  it('marks a slot as BUSY when an active appointment overlaps it', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor());
    // 08:00-08:20 local time (winter, UTC+2) is 06:00Z
    mockPrisma.appointment.findMany.mockResolvedValue([
      { startTime: new Date('2099-01-05T06:00:00Z'), endTime: new Date('2099-01-05T06:20:00Z') },
    ]);

    const result = await service.getAvailability('doc-1', query);

    expect(result.slots.map((s) => s.status)).toEqual(['BUSY', 'FREE', 'FREE']);
  });

  it('returns no slots on a day when the doctor is on leave', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor());
    mockPrisma.doctorLeave.findMany.mockResolvedValue([{ startDate: new Date('2099-01-01T00:00:00Z'), endDate: new Date('2099-01-10T00:00:00Z') }]);

    const result = await service.getAvailability('doc-1', query);

    expect(result.slots).toEqual([]);
  });

  it('does not offer the slots that touch a break of the doctor', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(
      doctor({ breaks: [{ dayOfWeek: 'MONDAY', startTime: '08:20', endTime: '08:40' }] }),
    );

    const result = await service.getAvailability('doc-1', query);

    // 08:00-08:20 is fine, 08:20-08:40 is the break, 08:40-09:00 is fine
    expect(result.slots).toHaveLength(2);
  });

  it('does not load cancelled or rejected appointments', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(doctor());

    await service.getAvailability('doc-1', query);

    const where = mockPrisma.appointment.findMany.mock.calls[0][0].where;
    expect(where.status.notIn).toEqual(expect.arrayContaining(['CANCELLED', 'REJECTED']));
  });
});

describe('availabilityQuerySchema', () => {
  const ok = { from: '2026-11-16', to: '2026-11-22', type: 'ONLINE' };

  it('accepts a valid week', () => {
    expect(availabilityQuerySchema.safeParse(ok).success).toBe(true);
  });

  it('rejects bad dates, a wrong order and an unknown type', () => {
    expect(availabilityQuerySchema.safeParse({ ...ok, from: '16-11-2026' }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ ...ok, from: '2026-11-30' }).success).toBe(false);
    expect(availabilityQuerySchema.safeParse({ ...ok, type: 'PHONE' }).success).toBe(false);
  });

  it('rejects ranges longer than 31 days', () => {
    expect(availabilityQuerySchema.safeParse({ ...ok, to: '2026-12-31' }).success).toBe(false);
  });
});
