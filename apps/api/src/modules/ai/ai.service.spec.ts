import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AI_DISCLAIMER } from '@medconnect/shared';
import { AiService } from './ai.service';
import { LlmClient } from './llm.client';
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

  const mockLlmClient = {
    isConfigured: jest.fn().mockReturnValue(false),
    complete: jest.fn(),
  };

  beforeEach(async () => {
    mockPrismaService.specialty.findMany.mockResolvedValue([
      { id: '1', name: 'Cardiologie' },
      { id: '2', name: 'Dermatologie' },
      { id: '3', name: 'Neurologie' },
      { id: '4', name: 'Medicină Generală' },
    ]);
    mockPrismaService.appointment.findUnique.mockReset();
    mockPrismaService.consultationNote.findUnique.mockReset();
    mockPrismaService.consultationNote.update.mockReset();
    mockLlmClient.isConfigured.mockReset().mockReturnValue(false);
    mockLlmClient.complete.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: LlmClient,
          useValue: mockLlmClient,
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should recommend Cardiologie for heart symptoms (heuristic fallback)', async () => {
    const result = await service.triageSymptoms({
      symptomsDescription: 'Simt dureri în piept și palpitații puternice de două zile.',
    });

    expect(result.suggestedSpecialty).toEqual({ id: '1', name: 'Cardiologie' });
    expect(result.disclaimer).toBe(AI_DISCLAIMER);
    expect(result.disclaimer).toContain('orientativă');
    expect(mockLlmClient.complete).not.toHaveBeenCalled();
  });

  describe('triageSymptoms cu LLM real (#177)', () => {
    beforeEach(() => {
      mockLlmClient.isConfigured.mockReturnValue(true);
    });

    it('apelează LLM cu prompt anonimizat (fără PII) și mapează strict specialitatea din DB', async () => {
      mockLlmClient.complete.mockResolvedValue({
        text: '{"specialty": "Neurologie", "reasoning": "Migrenele persistente și amețelile justifică o evaluare neurologică. Un medic neurolog va stabili investigațiile necesare."}',
        provider: 'anthropic',
        model: 'claude-3-5-haiku-latest',
        latencyMs: 320,
      });

      const result = await service.triageSymptoms({
        symptomsDescription:
          'Mă numesc Ion Popescu, CNP 1950512401234, email ion@test.ro, tel 0722123456. Am migrene și amețeli severe.',
        patientAge: 38,
        durationDays: 4,
      });

      expect(mockLlmClient.complete).toHaveBeenCalledTimes(1);
      const sentRequest = mockLlmClient.complete.mock.calls[0][0];
      expect(sentRequest.userPrompt).not.toContain('Ion Popescu');
      expect(sentRequest.userPrompt).not.toContain('1950512401234');
      expect(sentRequest.userPrompt).not.toContain('ion@test.ro');
      expect(sentRequest.userPrompt).not.toContain('0722123456');
      expect(sentRequest.userPrompt).toContain('migrene și amețeli severe');
      expect(sentRequest.systemPrompt).toContain('Cardiologie');
      expect(sentRequest.systemPrompt).toContain('Neurologie');

      expect(result).toEqual({
        suggestedSpecialty: { id: '3', name: 'Neurologie' },
        reasoning:
          'Migrenele persistente și amețelile justifică o evaluare neurologică. Un medic neurolog va stabili investigațiile necesare.',
        disclaimer: AI_DISCLAIMER,
      });
    });

    it('acceptă JSON înfășurat în bloc markdown și potrivire fără diacritice/majuscule pentru specialitate din DB', async () => {
      mockLlmClient.complete.mockResolvedValue({
        text: '```json\n{"specialty": "medicina generala", "reasoning": "Pentru evaluarea inițială a simptomelor ușoare se recomandă medicina generală."}\n```',
        provider: 'openai',
        model: 'gpt-4o-mini',
        latencyMs: 280,
      });

      const result = await service.triageSymptoms({
        symptomsDescription: 'Am oboseală ușoară și febră mică de două zile.',
      });

      expect(result.suggestedSpecialty).toEqual({ id: '4', name: 'Medicină Generală' });
      expect(result.reasoning).toContain('medicina generală');
    });

    it('respinge specialitățile halucinate care nu există în DB și revine la fallback-ul validat pe DB', async () => {
      mockLlmClient.complete.mockResolvedValue({
        text: '{"specialty": "Oncologie Experimentală", "reasoning": "Specialitate inventată."}',
        provider: 'anthropic',
        model: 'claude-3-5-haiku-latest',
        latencyMs: 210,
      });

      const result = await service.triageSymptoms({
        symptomsDescription: 'Am o erupție pe piele și mâncărimi persistente.',
      });

      expect(result.suggestedSpecialty).toEqual({ id: '2', name: 'Dermatologie' });
      expect(result.disclaimer).toBe(AI_DISCLAIMER);
    });

    it('revine la fallback-ul heuristic când apelul LLM eșuează (eroare rețea / timeout)', async () => {
      mockLlmClient.complete.mockRejectedValue(new Error('timeout 12000ms'));

      const result = await service.triageSymptoms({
        symptomsDescription: 'Dureri în piept și palpitații după efort fizic.',
      });

      expect(result.suggestedSpecialty).toEqual({ id: '1', name: 'Cardiologie' });
      expect(result.disclaimer).toBe(AI_DISCLAIMER);
    });

    it('mapează strict la o specialitate existentă în DB chiar și în fallback când specialitatea heuristică lipsește din DB', async () => {
      mockLlmClient.isConfigured.mockReturnValue(false);
      // Oftalmologie nu există în lista de specialități din mockPrismaService -> trebuie să mapeze la Medicină Generală (id: '4')
      const result = await service.triageSymptoms({
        symptomsDescription: 'Am vedere încețoșată și lăcrimare continuă la ambii ochi.',
      });

      expect(result.suggestedSpecialty).toEqual({ id: '4', name: 'Medicină Generală' });
    });
  });

  describe('summarizeConsultation (#179)', () => {
    it('should summarize consultation in patient-friendly terms (fallback when unconfigured)', async () => {
      const result = await service.summarizeConsultation(
        'Hipertensiune arterială stadiul 1',
        'Reduceți sarea din dietă și faceți mișcare 30 de minute pe zi.',
      );

      expect(result.summary).toContain('Hipertensiune arterială');
      expect(result.summary).toContain('Reduceți sarea');
      expect(result.disclaimer).toBe(AI_DISCLAIMER);
    });

    it('generează rezumat prin LLM fără PII când AI_API_KEY este configurat', async () => {
      mockLlmClient.isConfigured.mockReturnValue(true);
      mockLlmClient.complete.mockResolvedValue({
        text: 'Medicul a observat o creștere ușoară a tensiunii arteriale. Pentru a o menține sub control, vă recomandă reducerea consumului de sare și 30 de minute de mișcare zilnic.',
        provider: 'anthropic',
        model: 'claude-3-5-haiku-latest',
        latencyMs: 410,
      });

      const result = await service.summarizeConsultation(
        'Pacientul Ion Popescu (CNP 1950512401234): Hipertensiune arterială stadiul 1',
        'Reduceți sarea; contact ion@test.ro.',
      );

      const sentRequest = mockLlmClient.complete.mock.calls[0][0];
      expect(sentRequest.userPrompt).not.toContain('Ion Popescu');
      expect(sentRequest.userPrompt).not.toContain('1950512401234');
      expect(sentRequest.userPrompt).not.toContain('ion@test.ro');
      expect(result.summary).toContain('tensiunii arteriale');
      expect(result.disclaimer).toBe(AI_DISCLAIMER);
    });

    it('limitează rezumatul LLM la maximum 2000 de caractere și revine la fallback la eroare', async () => {
      mockLlmClient.isConfigured.mockReturnValue(true);
      mockLlmClient.complete.mockResolvedValueOnce({
        text: 'A'.repeat(2500),
        provider: 'openai',
        model: 'gpt-4o-mini',
        latencyMs: 300,
      });

      const longResult = await service.summarizeConsultation('Gripă', 'Odihnă și hidratare.');
      expect(longResult.summary.length).toBeLessThanOrEqual(2000);

      mockLlmClient.complete.mockRejectedValueOnce(new Error('503 Service Unavailable'));
      const fallbackResult = await service.summarizeConsultation('Gripă', 'Odihnă și hidratare.');
      expect(fallbackResult.summary).toContain('Gripă');
      expect(fallbackResult.summary).toContain('Odihnă și hidratare.');
      expect(fallbackResult.disclaimer).toBe(AI_DISCLAIMER);
    });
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
