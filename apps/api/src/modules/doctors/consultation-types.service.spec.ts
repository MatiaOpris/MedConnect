import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, ConsultationType } from '@prisma/client';
import { ConsultationType as SharedConsultationType } from '@medconnect/shared';
import { ConsultationTypesService } from './consultation-types.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: { findUnique: jest.fn() },
  doctorConsultationType: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  appointment: { count: jest.fn() },
};

const existingType = {
  id: 'type-1',
  doctorId: 'doctor-1',
  type: ConsultationType.ONLINE,
  durationMinutes: 20,
  price: 150,
};

describe('ConsultationTypesService', () => {
  let service: ConsultationTypesService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doctor-1' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [ConsultationTypesService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get(ConsultationTypesService);
  });

  it('aruncă NotFoundException dacă utilizatorul nu are profil de medic', async () => {
    mockPrisma.doctorProfile.findUnique.mockResolvedValue(null);

    await expect(service.list('user-x')).rejects.toThrow(NotFoundException);
  });

  describe('list', () => {
    it('returnează doar tipurile medicului curent', async () => {
      mockPrisma.doctorConsultationType.findMany.mockResolvedValue([existingType]);

      const result = await service.list('user-1');

      expect(mockPrisma.doctorConsultationType.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { doctorId: 'doctor-1' } }),
      );
      expect(result).toEqual([existingType]);
    });
  });

  describe('create', () => {
    const input = { type: SharedConsultationType.IN_PERSON, durationMinutes: 45, price: 300 };

    it('creează tipul pentru medicul curent', async () => {
      mockPrisma.doctorConsultationType.findUnique.mockResolvedValue(null);
      mockPrisma.doctorConsultationType.create.mockResolvedValue({ id: 'new', ...input });

      await service.create('user-1', input);

      expect(mockPrisma.doctorConsultationType.create).toHaveBeenCalledWith({
        data: { doctorId: 'doctor-1', ...input },
      });
    });

    it('aruncă ConflictException dacă tipul există deja', async () => {
      mockPrisma.doctorConsultationType.findUnique.mockResolvedValue(existingType);

      await expect(service.create('user-1', input)).rejects.toThrow(ConflictException);
      expect(mockPrisma.doctorConsultationType.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('actualizează doar câmpurile primite', async () => {
      mockPrisma.doctorConsultationType.findFirst.mockResolvedValue(existingType);
      mockPrisma.doctorConsultationType.update.mockResolvedValue({
        ...existingType,
        durationMinutes: 25,
      });

      await service.update('user-1', 'type-1', { durationMinutes: 25 });

      expect(mockPrisma.doctorConsultationType.update).toHaveBeenCalledWith({
        where: { id: 'type-1' },
        data: { durationMinutes: 25 },
      });
    });

    it('caută tipul doar printre cele ale medicului curent', async () => {
      mockPrisma.doctorConsultationType.findFirst.mockResolvedValue(null);

      await expect(service.update('user-1', 'type-altcuiva', { price: 10 })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrisma.doctorConsultationType.findFirst).toHaveBeenCalledWith({
        where: { id: 'type-altcuiva', doctorId: 'doctor-1' },
      });
      expect(mockPrisma.doctorConsultationType.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('șterge tipul când nu are programări viitoare active', async () => {
      mockPrisma.doctorConsultationType.findFirst.mockResolvedValue(existingType);
      mockPrisma.appointment.count.mockResolvedValue(0);

      await expect(service.remove('user-1', 'type-1')).resolves.toEqual({ deleted: true });

      expect(mockPrisma.appointment.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          doctorId: 'doctor-1',
          type: ConsultationType.ONLINE,
          status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
        }),
      });
      expect(mockPrisma.doctorConsultationType.delete).toHaveBeenCalledWith({
        where: { id: 'type-1' },
      });
    });

    it('refuză ștergerea (409) dacă există programări viitoare active', async () => {
      mockPrisma.doctorConsultationType.findFirst.mockResolvedValue(existingType);
      mockPrisma.appointment.count.mockResolvedValue(2);

      await expect(service.remove('user-1', 'type-1')).rejects.toThrow(ConflictException);
      expect(mockPrisma.doctorConsultationType.delete).not.toHaveBeenCalled();
    });

    it('aruncă NotFoundException pentru un tip care nu e al medicului', async () => {
      mockPrisma.doctorConsultationType.findFirst.mockResolvedValue(null);

      await expect(service.remove('user-1', 'type-altcuiva')).rejects.toThrow(NotFoundException);
    });
  });
});
