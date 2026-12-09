import { ForbiddenException, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AppointmentStatus, ConsultationType, Prisma, Role } from '@prisma/client';
import {
  ACCOUNT_DELETION_CANCELLATION_REASON,
  AccountService,
  STAFF_DELETION_FORBIDDEN_MESSAGE,
  WRONG_PASSWORD_MESSAGE,
  anonymizedEmail,
  exportFileName,
} from './account.service';
import { PrismaService } from '../../database/prisma.service';
import { PASSWORD_HASH_OPTIONS } from '../auth/auth.password';

jest.mock('argon2', () => ({
  argon2id: 2,
  hash: jest.fn(),
  verify: jest.fn(),
}));

import * as argon2 from 'argon2';

const NOW = new Date('2026-12-07T10:00:00.000Z');

const tx = {
  appointment: { updateMany: jest.fn() },
  medicalRecord: { deleteMany: jest.fn() },
  doctorReview: { deleteMany: jest.fn() },
  user: { update: jest.fn() },
};

const mockPrisma = {
  user: { findUnique: jest.fn() },
  $transaction: jest.fn(),
};

const patientRow = {
  id: 'patient-1',
  email: 'ion@example.com',
  firstName: 'Ion',
  lastName: 'Popescu',
  phoneNumber: '+40721000000',
  role: Role.PATIENT,
  gdprConsent: true,
  gdprConsentAt: new Date('2026-01-01T08:00:00.000Z'),
  createdAt: new Date('2026-01-01T08:00:00.000Z'),
  updatedAt: new Date('2026-01-02T08:00:00.000Z'),
  medicalRecord: {
    allergies: ['penicilină'],
    chronicConditions: [],
    currentMedications: [],
    updatedAt: new Date('2026-01-02T08:00:00.000Z'),
  },
  doctorProfile: null,
  appointments: [
    {
      id: 'appt-1',
      type: ConsultationType.ONLINE,
      status: AppointmentStatus.COMPLETED,
      startTime: new Date('2026-02-01T09:00:00.000Z'),
      endTime: new Date('2026-02-01T09:20:00.000Z'),
      price: new Prisma.Decimal('120.00'),
      cancellationReason: null,
      createdAt: new Date('2026-01-20T09:00:00.000Z'),
      specialty: { name: 'Cardiologie' },
      doctor: { clinicName: 'Clinica A', city: 'Cluj', user: { firstName: 'Ana', lastName: 'Ionescu' } },
      consultationNote: {
        diagnosis: 'Hipertensiune',
        recommendations: 'Mișcare zilnică',
        aiSummary: null,
        createdAt: new Date('2026-02-01T09:30:00.000Z'),
        updatedAt: new Date('2026-02-01T09:30:00.000Z'),
      },
    },
  ],
  reviews: [
    {
      id: 'rev-1',
      rating: 5,
      comment: 'Foarte bine',
      createdAt: new Date('2026-02-02T09:00:00.000Z'),
      doctor: { user: { firstName: 'Ana', lastName: 'Ionescu' } },
    },
  ],
};

describe('AccountService', () => {
  let service: AccountService;

  beforeEach(() => {
    jest.resetAllMocks();
    mockPrisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
    tx.appointment.updateMany.mockResolvedValue({ count: 2 });
    tx.medicalRecord.deleteMany.mockResolvedValue({ count: 1 });
    tx.doctorReview.deleteMany.mockResolvedValue({ count: 1 });
    tx.user.update.mockResolvedValue({});
    (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$random');
    service = new AccountService(mockPrisma as unknown as PrismaService);
  });

  describe('exportData', () => {
    it('cere doar câmpurile permise: fără passwordHash și fără clinicalNotes', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patientRow);

      await service.exportData('patient-1', NOW);

      const query = mockPrisma.user.findUnique.mock.calls[0][0];
      expect(query.where).toEqual({ id: 'patient-1' });
      expect(query.select.passwordHash).toBeUndefined();
      expect(query.select.appointments.select.consultationNote.select).toEqual({
        diagnosis: true,
        recommendations: true,
        aiSummary: true,
        createdAt: true,
        updatedAt: true,
      });
      expect(JSON.stringify(query)).not.toContain('clinicalNotes');
      expect(JSON.stringify(query)).not.toContain('videoRoomUrl');
    });

    it('pacient: cont, consimțământ, dosar, programări cu medic/specialitate/preț și recenzii', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patientRow);

      const result = await service.exportData('patient-1', NOW);

      expect(result.exportedAt).toBe(NOW.toISOString());
      expect(result.account).toEqual({
        id: 'patient-1',
        email: 'ion@example.com',
        firstName: 'Ion',
        lastName: 'Popescu',
        phoneNumber: '+40721000000',
        role: Role.PATIENT,
        createdAt: patientRow.createdAt,
        updatedAt: patientRow.updatedAt,
      });
      expect(result.consent).toEqual({ gdprConsent: true, gdprConsentAt: patientRow.gdprConsentAt });
      expect(result.medicalRecord?.allergies).toEqual(['penicilină']);
      expect(result.appointments).toEqual([
        expect.objectContaining({
          id: 'appt-1',
          doctor: { name: 'Ana Ionescu', clinicName: 'Clinica A', city: 'Cluj' },
          specialty: 'Cardiologie',
          type: ConsultationType.ONLINE,
          status: AppointmentStatus.COMPLETED,
          price: '120',
          consultationNote: expect.objectContaining({ diagnosis: 'Hipertensiune' }),
        }),
      ]);
      expect(result.reviews).toEqual([
        expect.objectContaining({ id: 'rev-1', doctor: 'Ana Ionescu', rating: 5 }),
      ]);
      expect(result).not.toHaveProperty('doctorProfile');

      const json = JSON.stringify(result);
      expect(json).not.toContain('passwordHash');
      expect(json).not.toContain('clinicalNotes');
    });

    it('medic: include profilul de medic, fără date despre pacienții lui', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        ...patientRow,
        id: 'doc-1',
        role: Role.DOCTOR,
        medicalRecord: null,
        appointments: [],
        reviews: [],
        doctorProfile: {
          clinicName: 'Clinica A',
          city: 'Cluj',
          experienceYears: 10,
          consultationFee: new Prisma.Decimal('150.00'),
          approvalStatus: 'APPROVED',
          bio: null,
          createdAt: NOW,
          updatedAt: NOW,
          specialties: [{ specialty: { name: 'Cardiologie' } }],
          consultationTypes: [{ type: ConsultationType.IN_PERSON, durationMinutes: 30, price: new Prisma.Decimal('150') }],
          weeklySchedules: [],
        },
      });

      const result = await service.exportData('doc-1', NOW);

      expect(result.doctorProfile).toEqual(
        expect.objectContaining({
          clinicName: 'Clinica A',
          consultationFee: '150',
          specialties: ['Cardiologie'],
          consultationTypes: [{ type: ConsultationType.IN_PERSON, durationMinutes: 30, price: '150' }],
        }),
      );
      const query = mockPrisma.user.findUnique.mock.calls[0][0];
      expect(query.select.doctorProfile.select.appointments).toBeUndefined();
      expect(query.select.doctorProfile.select.reviews).toBeUndefined();
    });

    it('404 dacă utilizatorul nu există', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      await expect(service.exportData('x', NOW)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('deleteAccount', () => {
    const patient = { id: 'patient-1', role: Role.PATIENT, passwordHash: '$argon2id$stored', deletedAt: null };

    it.each([Role.DOCTOR, Role.ADMIN])('403 pentru rolul %s, fără nicio modificare', async (role) => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...patient, role });

      const err = await service.deleteAccount('patient-1', 'Parola123', NOW).catch((e) => e);

      expect(err).toBeInstanceOf(ForbiddenException);
      expect(err.message).toBe(STAFF_DELETION_FORBIDDEN_MESSAGE);
      expect(argon2.verify).not.toHaveBeenCalled();
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('401 la parolă greșită, fără tranzacție', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patient);
      (argon2.verify as jest.Mock).mockResolvedValue(false);

      const err = await service.deleteAccount('patient-1', 'gresit', NOW).catch((e) => e);

      expect(err).toBeInstanceOf(UnauthorizedException);
      expect(err.message).toBe(WRONG_PASSWORD_MESSAGE);
      expect(argon2.verify).toHaveBeenCalledWith('$argon2id$stored', 'gresit');
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('401 (nu 500) dacă argon2.verify aruncă', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      mockPrisma.user.findUnique.mockResolvedValue(patient);
      (argon2.verify as jest.Mock).mockRejectedValue(new Error('hash corupt'));

      await expect(service.deleteAccount('patient-1', 'x', NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('404 pentru cont inexistent sau deja șters', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(service.deleteAccount('x', 'p', NOW)).rejects.toBeInstanceOf(NotFoundException);

      mockPrisma.user.findUnique.mockResolvedValueOnce({ ...patient, deletedAt: NOW });
      await expect(service.deleteAccount('x', 'p', NOW)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('într-o tranzacție: anulează doar programările viitoare active, șterge dosarul și recenziile, anonimizează', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patient);
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      const result = await service.deleteAccount('patient-1', 'Parola123', NOW);

      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      // Programările trecute (și cele deja finalizate/anulate) nu sunt atinse: filtrul cere start > acum.
      expect(tx.appointment.updateMany).toHaveBeenCalledWith({
        where: {
          patientId: 'patient-1',
          status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
          startTime: { gt: NOW },
        },
        data: { status: AppointmentStatus.CANCELLED, cancellationReason: ACCOUNT_DELETION_CANCELLATION_REASON },
      });
      expect(tx.medicalRecord.deleteMany).toHaveBeenCalledWith({ where: { patientId: 'patient-1' } });
      expect(tx.doctorReview.deleteMany).toHaveBeenCalledWith({ where: { patientId: 'patient-1' } });
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'patient-1' },
        data: {
          email: 'deleted-patient-1@deleted.medconnect.invalid',
          firstName: 'Utilizator',
          lastName: 'șters',
          phoneNumber: null,
          passwordHash: '$argon2id$random',
          gdprConsent: false,
          deletedAt: NOW,
        },
      });
      expect(result).toEqual({ message: expect.stringContaining('Contul a fost șters'), cancelledAppointments: 2 });
    });

    it('parola nouă este hash-ul unei valori aleatoare, nu al parolei vechi', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patient);
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      await service.deleteAccount('patient-1', 'Parola123', NOW);

      const [secret, options] = (argon2.hash as jest.Mock).mock.calls[0];
      expect(secret).not.toBe('Parola123');
      expect(secret.length).toBeGreaterThanOrEqual(32);
      expect(options).toEqual(PASSWORD_HASH_OPTIONS);
    });

    it('o eroare în tranzacție se propagă (nimic parțial)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(patient);
      (argon2.verify as jest.Mock).mockResolvedValue(true);
      tx.user.update.mockRejectedValue(new Error('db down'));

      await expect(service.deleteAccount('patient-1', 'Parola123', NOW)).rejects.toThrow('db down');
    });
  });

  it('helpers: email anonimizat și nume fișier export', () => {
    expect(anonymizedEmail('abc')).toBe('deleted-abc@deleted.medconnect.invalid');
    expect(exportFileName(NOW)).toBe('medconnect-export-2026-12-07.json');
  });
});
