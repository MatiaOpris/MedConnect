import { Test, TestingModule } from '@nestjs/testing';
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
  };

  beforeEach(async () => {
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
});
