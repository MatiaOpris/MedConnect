import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { PrismaService } from '../../database/prisma.service';
import { Role } from '@prisma/client';

const mockUser = {
  id: 'uuid-1',
  email: 'test@example.com',
  firstName: 'Ion',
  lastName: 'Popescu',
  phoneNumber: '+40721000000',
  role: Role.PATIENT,
  gdprConsent: true,
  createdAt: new Date('2024-01-01'),
  medicalRecord: {
    allergies: [],
    chronicConditions: [],
    currentMedications: [],
  },
  doctorProfile: null,
};

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  medicalRecord: {
    upsert: jest.fn(),
  },
};

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  describe('getProfile', () => {
    it('returnează profilul utilizatorului existent', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.getProfile('uuid-1');

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'uuid-1' } }),
      );
      expect(result.email).toBe(mockUser.email);
      expect(result.role).toBe(Role.PATIENT);
    });

    it('aruncă NotFoundException pentru utilizator inexistent', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile('id-inexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateContactInfo', () => {
    it('actualizează datele de contact ale utilizatorului', async () => {
      const updated = { ...mockUser, firstName: 'Gheorghe' };
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.user.update.mockResolvedValue(updated);

      const result = await service.updateContactInfo('uuid-1', { firstName: 'Gheorghe' });

      expect(mockPrisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'uuid-1' },
          data: { firstName: 'Gheorghe' },
        }),
      );
      expect(result.firstName).toBe('Gheorghe');
    });

    it('aruncă NotFoundException pentru utilizator inexistent', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.updateContactInfo('id-inexistent', { firstName: 'Gheorghe' }),
      ).rejects.toThrow(NotFoundException);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('updateMedicalRecord', () => {
    it('upsert-ează fișa medicală a pacientului', async () => {
      const record = {
        allergies: ['Polen'],
        chronicConditions: [],
        currentMedications: ['Noliprel'],
      };
      mockPrisma.medicalRecord.upsert.mockResolvedValue({ patientId: 'uuid-1', ...record });

      const result = await service.updateMedicalRecord('uuid-1', record);

      expect(mockPrisma.medicalRecord.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { patientId: 'uuid-1' },
          update: record,
          create: { patientId: 'uuid-1', ...record },
        }),
      );
      expect(result.allergies).toEqual(['Polen']);
    });
  });
});
