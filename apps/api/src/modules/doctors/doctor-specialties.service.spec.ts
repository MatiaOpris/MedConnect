import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { doctorSpecialtyInputSchema } from '@medconnect/shared';
import { DoctorSpecialtiesService } from './doctor-specialties.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  specialty: { findUnique: jest.fn() },
  doctorSpecialty: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
};

const link = (specialtyId: string, name = specialtyId) => ({
  doctorId: 'doc-1',
  specialtyId,
  specialty: { id: specialtyId, name },
});

describe('DoctorSpecialtiesService', () => {
  let service: DoctorSpecialtiesService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doc-1' });
    const module = await Test.createTestingModule({
      providers: [DoctorSpecialtiesService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(DoctorSpecialtiesService);
  });

  it('throws NotFound when the user has no doctor profile', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.list('user-x')).rejects.toThrow(NotFoundException);
  });

  it('list returns the specialties sorted by name', async () => {
    mockPrisma.doctorSpecialty.findMany.mockResolvedValue([link('b', 'Neurology'), link('a', 'Cardiology')]);

    const result = await service.list('user-1');

    expect(result.map((s) => s.name)).toEqual(['Cardiology', 'Neurology']);
  });

  it('add rejects a specialty that does not exist', async () => {
    mockPrisma.specialty.findUnique.mockResolvedValue(null);

    await expect(service.add('user-1', 'nope')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.doctorSpecialty.create).not.toHaveBeenCalled();
  });

  it('add rejects a specialty the doctor already has', async () => {
    mockPrisma.specialty.findUnique.mockResolvedValue({ id: 'a' });
    mockPrisma.doctorSpecialty.findUnique.mockResolvedValue(link('a'));

    await expect(service.add('user-1', 'a')).rejects.toThrow(ConflictException);
    expect(mockPrisma.doctorSpecialty.create).not.toHaveBeenCalled();
  });

  it('add creates the link and returns the new list', async () => {
    mockPrisma.specialty.findUnique.mockResolvedValue({ id: 'a' });
    mockPrisma.doctorSpecialty.findUnique.mockResolvedValue(null);
    mockPrisma.doctorSpecialty.findMany.mockResolvedValue([link('a', 'Cardiology')]);

    const result = await service.add('user-1', 'a');

    expect(mockPrisma.doctorSpecialty.create).toHaveBeenCalledWith({ data: { doctorId: 'doc-1', specialtyId: 'a' } });
    expect(result).toEqual([{ id: 'a', name: 'Cardiology' }]);
  });

  it('remove throws NotFound for a specialty the doctor does not have', async () => {
    mockPrisma.doctorSpecialty.findMany.mockResolvedValue([link('a'), link('b')]);

    await expect(service.remove('user-1', 'c')).rejects.toThrow(NotFoundException);
    expect(mockPrisma.doctorSpecialty.delete).not.toHaveBeenCalled();
  });

  it('remove does not allow deleting the last specialty', async () => {
    mockPrisma.doctorSpecialty.findMany.mockResolvedValue([link('a')]);

    await expect(service.remove('user-1', 'a')).rejects.toThrow(BadRequestException);
    expect(mockPrisma.doctorSpecialty.delete).not.toHaveBeenCalled();
  });

  it('remove deletes the link when the doctor has more than one specialty', async () => {
    mockPrisma.doctorSpecialty.findMany.mockResolvedValue([link('a'), link('b')]);

    await service.remove('user-1', 'a');

    expect(mockPrisma.doctorSpecialty.delete).toHaveBeenCalledWith({
      where: { doctorId_specialtyId: { doctorId: 'doc-1', specialtyId: 'a' } },
    });
  });
});

describe('doctorSpecialtyInputSchema', () => {
  it('needs a specialtyId', () => {
    expect(doctorSpecialtyInputSchema.safeParse({}).success).toBe(false);
    expect(doctorSpecialtyInputSchema.safeParse({ specialtyId: 'abc' }).success).toBe(true);
  });
});
