import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { updateDoctorProfileSchema } from '@medconnect/shared';
import { DoctorProfileService } from './doctor-profile.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findUnique: jest.fn(), update: jest.fn() },
};

describe('DoctorProfileService', () => {
  let service: DoctorProfileService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [DoctorProfileService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(DoctorProfileService);
  });

  it('getMine looks the profile up by the user id', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });

    await expect(service.getMine('user-1')).resolves.toEqual({ id: 'doc-1' });
    expect(mockPrisma.doctorProfile.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } }),
    );
  });

  it('getMine and updateMine throw NotFound when there is no profile', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.getMine('user-x')).rejects.toThrow(NotFoundException);
    await expect(service.updateMine('user-x', { city: 'Cluj' })).rejects.toThrow(NotFoundException);
    expect(mockPrisma.doctorProfile.update).not.toHaveBeenCalled();
  });

  it('updateMine only updates the profile that belongs to the user', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1', userId: 'user-1' });
    mockPrisma.doctorProfile.update.mockResolvedValue({ id: 'doc-1', city: 'Cluj' });

    await service.updateMine('user-1', { city: 'Cluj' });

    expect(mockPrisma.doctorProfile.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'doc-1' }, data: { city: 'Cluj' } }),
    );
  });
});

describe('updateDoctorProfileSchema', () => {
  it('accepts a partial update', () => {
    expect(updateDoctorProfileSchema.safeParse({ city: 'Cluj', bio: null }).success).toBe(true);
  });

  it('rejects an empty body', () => {
    expect(updateDoctorProfileSchema.safeParse({}).success).toBe(false);
  });

  it('rejects negative experience and unknown fields', () => {
    expect(updateDoctorProfileSchema.safeParse({ experienceYears: -1 }).success).toBe(false);
    // approvalStatus must never be editable by the doctor
    expect(updateDoctorProfileSchema.safeParse({ approvalStatus: 'APPROVED' }).success).toBe(false);
  });
});
