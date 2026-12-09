import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AiService } from './ai.service';
import { PrismaService } from '../../database/prisma.service';

describe('AiService', () => {
  let service: AiService;

  const mockPrismaService = {
    specialty: {
      findMany: jest.fn().mockResolvedValue([
        { id: '1', name: 'Cardiologie' },
        { id: '2', name: 'Dermatologie' },
        { id: '3', name: 'Neurologie' },
        { id: '4', name: 'Medicină Generală' },
      ]),
    },
    appointment: { findUnique: jest.fn() },
    consultationNote: { findUnique: jest.fn(), update: jest.fn() },
  };

  beforeEach(async () => {
    mockPrismaService.appointment.findUnique.mockReset();
    mockPrismaService.consultationNote.findUnique.mockReset();
    mockPrismaService.consultationNote.update.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should recommend Cardiologie for heart symptoms', async () => {
    const result = await service.triageSymptoms({
      symptomsDescription: 'Simt dureri în piept și palpitații puternice de două zile.',
    });

    expect(result.suggestedSpecialty.name).toBe('Cardiologie');
    expect(result.disclaimer).toContain('orientativă');
  });

  it('should summarize consultation in patient-friendly terms', async () => {
    const result = await service.summarizeConsultation(
      'Hipertensiune arterială stadiul 1',
      'Reduceți sarea din dietă și faceți mișcare 30 de minute pe zi.',
    );

    expect(result.summary).toContain('Hipertensiune arterială');
    expect(result.summary).toContain('Reduceți sarea');
  });

  describe('summarizeForAppointment', () => {
    const APP = '9d1f2a3b-4c5d-4e6f-8a7b-0c9d8e7f6a5b';
    const hours = (h: number) => new Date(Date.now() + h * 3_600_000);
    const appointment = (overrides = {}) => ({
      id: APP,
      patientId: 'patient-1',
      status: 'COMPLETED',
      startTime: hours(-2),
      doctor: { userId: 'doctor-1' },
      ...overrides,
    });
    const note = (aiSummary: string | null = null) => ({ diagnosis: 'Gripă', recommendations: 'Odihnă și lichide', aiSummary });
    const draft = { appointmentId: APP, diagnosis: 'Gripă', recommendations: 'Odihnă și lichide' };
    let generator: jest.SpyInstance;

    beforeEach(() => {
      generator = jest.spyOn(service, 'summarizeConsultation');
      mockPrismaService.appointment.findUnique.mockResolvedValue(appointment());
      mockPrismaService.consultationNote.findUnique.mockResolvedValue(note());
      mockPrismaService.consultationNote.update.mockResolvedValue({});
    });

    it('404 for an unknown appointment, before anything else', async () => {
      mockPrismaService.appointment.findUnique.mockResolvedValue(null);

      await expect(service.summarizeForAppointment('someone', { appointmentId: APP })).rejects.toThrow(NotFoundException);
      expect(mockPrismaService.consultationNote.findUnique).not.toHaveBeenCalled();
    });

    it('403 for another doctor or patient, before the note or status is checked', async () => {
      mockPrismaService.appointment.findUnique.mockResolvedValue(appointment({ status: 'PENDING' }));

      await expect(service.summarizeForAppointment('doctor-2', { appointmentId: APP })).rejects.toThrow(ForbiddenException);
      await expect(service.summarizeForAppointment('patient-2', draft)).rejects.toThrow(ForbiddenException);
      expect(mockPrismaService.consultationNote.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.consultationNote.update).not.toHaveBeenCalled();
    });

    it('the doctor regenerates from the saved note and overwrites the summary', async () => {
      mockPrismaService.consultationNote.findUnique.mockResolvedValue(note('Rezumat vechi'));

      const result = await service.summarizeForAppointment('doctor-1', { appointmentId: APP });

      expect(result.persisted).toBe(true);
      expect(result.appointmentId).toBe(APP);
      expect(result.summary).toContain('Gripă');
      expect(result.disclaimer).toEqual(expect.any(String));
      expect(mockPrismaService.consultationNote.update).toHaveBeenCalledWith({
        where: { appointmentId: APP },
        data: { aiSummary: result.summary },
      });
    });

    it('the patient gets an existing summary unchanged, without generating or writing', async () => {
      mockPrismaService.consultationNote.findUnique.mockResolvedValue(note('Editat de medic'));

      const result = await service.summarizeForAppointment('patient-1', { appointmentId: APP });

      expect(result).toEqual({
        appointmentId: APP,
        summary: 'Editat de medic',
        disclaimer: expect.any(String),
        persisted: true,
      });
      expect(generator).not.toHaveBeenCalled();
      expect(mockPrismaService.consultationNote.update).not.toHaveBeenCalled();
    });

    it('the patient generates and saves when the summary is null', async () => {
      const result = await service.summarizeForAppointment('patient-1', { appointmentId: APP });

      expect(result.persisted).toBe(true);
      expect(mockPrismaService.consultationNote.update).toHaveBeenCalledTimes(1);
    });

    it('404 when there is no note', async () => {
      mockPrismaService.consultationNote.findUnique.mockResolvedValue(null);

      await expect(service.summarizeForAppointment('doctor-1', { appointmentId: APP })).rejects.toThrow(NotFoundException);
      await expect(service.summarizeForAppointment('patient-1', { appointmentId: APP })).rejects.toThrow(NotFoundException);
    });

    it('404 when the note is deleted before the update', async () => {
      mockPrismaService.consultationNote.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: 'test' }),
      );

      await expect(service.summarizeForAppointment('doctor-1', { appointmentId: APP })).rejects.toThrow(NotFoundException);
    });

    it('draft preview by the doctor does not write, even without a note', async () => {
      mockPrismaService.consultationNote.findUnique.mockResolvedValue(null);

      const result = await service.summarizeForAppointment('doctor-1', draft);

      expect(result.persisted).toBe(false);
      expect(result.summary).toContain('Gripă');
      expect(mockPrismaService.consultationNote.findUnique).not.toHaveBeenCalled();
      expect(mockPrismaService.consultationNote.update).not.toHaveBeenCalled();
    });

    it('draft preview is Forbidden for the patient', async () => {
      await expect(service.summarizeForAppointment('patient-1', draft)).rejects.toThrow(ForbiddenException);
      expect(generator).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'REJECTED', 'CANCELLED'])('draft preview on a %s appointment is a 409', async (status) => {
      mockPrismaService.appointment.findUnique.mockResolvedValue(appointment({ status }));

      await expect(service.summarizeForAppointment('doctor-1', draft)).rejects.toThrow(ConflictException);
    });

    it('draft preview on an appointment that has not started is a 400', async () => {
      mockPrismaService.appointment.findUnique.mockResolvedValue(appointment({ status: 'CONFIRMED', startTime: hours(5) }));

      await expect(service.summarizeForAppointment('doctor-1', draft)).rejects.toThrow(BadRequestException);
    });

    it('draft preview works on a started CONFIRMED appointment', async () => {
      mockPrismaService.appointment.findUnique.mockResolvedValue(appointment({ status: 'CONFIRMED' }));

      expect((await service.summarizeForAppointment('doctor-1', draft)).persisted).toBe(false);
    });

    it('the generator only receives diagnosis and recommendations', async () => {
      mockPrismaService.consultationNote.findUnique.mockResolvedValue({ ...note(), clinicalNotes: 'SECRET' });

      await service.summarizeForAppointment('doctor-1', { appointmentId: APP });
      await service.summarizeForAppointment('doctor-1', draft);

      expect(mockPrismaService.consultationNote.findUnique.mock.calls[0][0].select).not.toHaveProperty('clinicalNotes');
      for (const call of generator.mock.calls) {
        expect(call).toEqual(['Gripă', 'Odihnă și lichide']);
      }
    });
  });
});
