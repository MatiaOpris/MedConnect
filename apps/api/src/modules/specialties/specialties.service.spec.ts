import { readFileSync } from 'fs';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { SpecialtiesService } from './specialties.service';
import { PrismaService } from '../../database/prisma.service';

describe('SpecialtiesService', () => {
  let service: SpecialtiesService;
  const prisma = {
    specialty: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [SpecialtiesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(SpecialtiesService);
  });

  it('lists specialties ordered by name', async () => {
    prisma.specialty.findMany.mockResolvedValue([{ id: '1', name: 'Cardiologie' }]);
    await expect(service.findAll()).resolves.toHaveLength(1);
    expect(prisma.specialty.findMany).toHaveBeenCalledWith({ orderBy: { name: 'asc' } });
  });

  it('creates a specialty with an optional description', async () => {
    prisma.specialty.create.mockResolvedValue({ id: '1', name: 'Urologie' });
    await service.create('Urologie');
    expect(prisma.specialty.create).toHaveBeenCalledWith({
      data: { name: 'Urologie', description: undefined },
    });
  });
});

describe('specialties migration', () => {
  const sql = readFileSync(
    join(__dirname, '../../../prisma/migrations/20261110120000_create_specialties/migration.sql'),
    'utf8',
  );

  it('creates the specialties table with a unique name', () => {
    expect(sql).toMatch(/CREATE TABLE (IF NOT EXISTS )?"specialties"/);
    expect(sql).toMatch(/CREATE UNIQUE INDEX (IF NOT EXISTS )?"specialties_name_key"/);
  });

  it('inserts several test specialties idempotently', () => {
    expect(sql).toContain('ON CONFLICT ("name") DO NOTHING');
    expect(sql).toContain("'Cardiologie'");
    expect(sql).toContain("'Dermatologie'");
  });
});
