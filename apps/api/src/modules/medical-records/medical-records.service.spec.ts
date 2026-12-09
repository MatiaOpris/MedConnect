import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppointmentStatus, Role } from '@prisma/client';
import { UserRole } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';
import { MedicalRecordsService } from './medical-records.service';

const prisma = {
  user: { findUnique: jest.fn() },
  doctorProfile: { findUnique: jest.fn() },
  appointment: { findFirst: jest.fn() },
  medicalRecord: { upsert: jest.fn() },
};

const updatedAt = new Date('2026-12-01T10:00:00.000Z');
const patientRow = (medicalRecord: unknown = {
  allergies: ['Penicilină'],
  chronicConditions: ['Hipertensiune'],
  currentMedications: ['Noliprel'],
  updatedAt,
}) => ({ id: 'p1', role: Role.PATIENT, firstName: 'Ioan', lastName: 'Popa', medicalRecord });

describe('MedicalRecordsService', () => {
  let service: MedicalRecordsService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [MedicalRecordsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(MedicalRecordsService);
  });

  describe('getForViewer', () => {
    it('pacientul își citește dosarul', async () => {
      prisma.user.findUnique.mockResolvedValue(patientRow());
      await expect(service.getForViewer({ id: 'p1', role: UserRole.PATIENT }, 'p1')).resolves.toEqual({
        patientId: 'p1',
        patient: { firstName: 'Ioan', lastName: 'Popa' },
        allergies: ['Penicilină'],
        chronicConditions: ['Hipertensiune'],
        currentMedications: ['Noliprel'],
        updatedAt: '2026-12-01T10:00:00.000Z',
      });
      expect(prisma.doctorProfile.findUnique).not.toHaveBeenCalled();
    });

    it('pacient fără rând de dosar: liste goale, updatedAt null, fără scrieri', async () => {
      prisma.user.findUnique.mockResolvedValue(patientRow(null));
      const view = await service.getForViewer({ id: 'p1', role: UserRole.PATIENT }, 'p1');
      expect(view).toMatchObject({ allergies: [], chronicConditions: [], currentMedications: [], updatedAt: null });
      expect(prisma.medicalRecord.upsert).not.toHaveBeenCalled();
    });

    it('pacientul care cere alt pacient primește 403 fără interogări', async () => {
      await expect(service.getForViewer({ id: 'p2', role: UserRole.PATIENT }, 'p1')).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('adminul primește 403', async () => {
      await expect(service.getForViewer({ id: 'a1', role: UserRole.ADMIN }, 'p1')).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('medicul cu programare are acces și căutarea filtrează pe statusurile permise', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'dp1' });
      prisma.appointment.findFirst.mockResolvedValue({ id: 'a1' });
      prisma.user.findUnique.mockResolvedValue(patientRow());
      const view = await service.getForViewer({ id: 'd1', role: UserRole.DOCTOR }, 'p1');
      expect(view.patientId).toBe('p1');
      expect(prisma.doctorProfile.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'd1' } }));
      const where = prisma.appointment.findFirst.mock.calls[0][0].where;
      expect(where.doctorId).toBe('dp1');
      expect(where.patientId).toBe('p1');
      expect([...where.status.in].sort()).toEqual(
        [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING].sort(),
      );
    });

    it('medicul fără programare relevantă (sau doar REJECTED/CANCELLED) primește 403', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'dp1' });
      prisma.appointment.findFirst.mockResolvedValue(null);
      await expect(service.getForViewer({ id: 'd1', role: UserRole.DOCTOR }, 'p1')).rejects.toThrow(ForbiddenException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('medicul fără profil primește 403', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue(null);
      await expect(service.getForViewer({ id: 'd1', role: UserRole.DOCTOR }, 'p1')).rejects.toThrow(ForbiddenException);
      expect(prisma.appointment.findFirst).not.toHaveBeenCalled();
    });

    it('medicul primește 403 și pentru un patientId inexistent (nu dezvăluie existența)', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'dp1' });
      prisma.appointment.findFirst.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.getForViewer({ id: 'd1', role: UserRole.DOCTOR }, 'missing')).rejects.toThrow(ForbiddenException);
    });

    it('404 când pacientul nu mai există', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.getForViewer({ id: 'p1', role: UserRole.PATIENT }, 'p1')).rejects.toThrow(NotFoundException);
    });

    it('404 când utilizatorul cerut nu e pacient (după ce accesul a trecut)', async () => {
      prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'dp1' });
      prisma.appointment.findFirst.mockResolvedValue({ id: 'a1' });
      prisma.user.findUnique.mockResolvedValue({ ...patientRow(), role: Role.DOCTOR });
      await expect(service.getForViewer({ id: 'd1', role: UserRole.DOCTOR }, 'p1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateOwn', () => {
    it('face upsert pe dosarul propriu și întoarce MedicalRecordView', async () => {
      const input = { allergies: ['Polen'], chronicConditions: [], currentMedications: ['Noliprel'] };
      prisma.medicalRecord.upsert.mockResolvedValue({
        id: 'r1',
        patientId: 'p1',
        ...input,
        updatedAt,
        patient: { firstName: 'Ioan', lastName: 'Popa' },
      });

      const result = await service.updateOwn('p1', input);

      expect(prisma.medicalRecord.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { patientId: 'p1' },
          update: input,
          create: { patientId: 'p1', ...input },
        }),
      );
      expect(result).toEqual({
        patientId: 'p1',
        patient: { firstName: 'Ioan', lastName: 'Popa' },
        ...input,
        updatedAt: '2026-12-01T10:00:00.000Z',
      });
      expect(result).not.toHaveProperty('id');
    });
  });
});
