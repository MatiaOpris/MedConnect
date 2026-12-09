import { readFileSync } from 'fs';
import { join } from 'path';
import { Test } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { createSpecialtySchema, updateSpecialtySchema } from '@medconnect/shared';
import { SpecialtiesService } from './specialties.service';
import { PrismaService } from '../../database/prisma.service';

describe('SpecialtiesService', () => {
  let service: SpecialtiesService;
  const prisma = {
    specialty: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    doctorSpecialty: { count: jest.fn() },
    appointment: { count: jest.fn() },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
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

  describe('create', () => {
    it('creates a specialty with an optional description', async () => {
      prisma.specialty.findFirst.mockResolvedValue(null);
      prisma.specialty.create.mockResolvedValue({ id: '1', name: 'Urologie' });
      await service.create('Urologie');
      expect(prisma.specialty.create).toHaveBeenCalledWith({
        data: { name: 'Urologie', description: undefined },
      });
    });

    it('refuses a name that exists already, whatever the letter case', async () => {
      prisma.specialty.findFirst.mockResolvedValue({ id: '9', name: 'Urologie' });

      await expect(service.create('urologie')).rejects.toThrow(ConflictException);
      expect(prisma.specialty.findFirst.mock.calls[0][0].where.name).toEqual({ equals: 'urologie', mode: 'insensitive' });
      expect(prisma.specialty.create).not.toHaveBeenCalled();
    });

    it('turns the unique index error into a 409 when two requests come together', async () => {
      prisma.specialty.findFirst.mockResolvedValue(null);
      prisma.specialty.create.mockRejectedValue({ code: 'P2002' });

      await expect(service.create('Urologie')).rejects.toThrow(ConflictException);
    });
  });

  describe('update', () => {
    it('throws NotFound for an unknown specialty', async () => {
      prisma.specialty.findUnique.mockResolvedValue(null);

      await expect(service.update('x', { name: 'Test' })).rejects.toThrow(NotFoundException);
      expect(prisma.specialty.update).not.toHaveBeenCalled();
    });

    it('checks the new name against the other specialties, not against itself', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.specialty.findFirst.mockResolvedValue(null);
      prisma.specialty.update.mockResolvedValue({ id: '1', name: 'Cardiology' });

      await service.update('1', { name: 'Cardiology' });

      expect(prisma.specialty.findFirst.mock.calls[0][0].where.id).toEqual({ not: '1' });
      expect(prisma.specialty.update).toHaveBeenCalledWith({ where: { id: '1' }, data: { name: 'Cardiology' } });
    });

    it('refuses a name that another specialty already has', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.specialty.findFirst.mockResolvedValue({ id: '2' });

      await expect(service.update('1', { name: 'Neurologie' })).rejects.toThrow(ConflictException);
    });

    it('does not check the name when only the description changes', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.specialty.update.mockResolvedValue({ id: '1' });

      await service.update('1', { description: 'New text' });

      expect(prisma.specialty.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('throws NotFound for an unknown specialty', async () => {
      prisma.specialty.findUnique.mockResolvedValue(null);

      await expect(service.remove('x')).rejects.toThrow(NotFoundException);
    });

    it('does not delete a specialty that doctors use', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.doctorSpecialty.count.mockResolvedValue(2);
      prisma.appointment.count.mockResolvedValue(0);

      await expect(service.remove('1')).rejects.toThrow(ConflictException);
      expect(prisma.specialty.delete).not.toHaveBeenCalled();
    });

    it('does not delete a specialty that appointments use', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.doctorSpecialty.count.mockResolvedValue(0);
      prisma.appointment.count.mockResolvedValue(1);

      await expect(service.remove('1')).rejects.toThrow(ConflictException);
      expect(prisma.specialty.delete).not.toHaveBeenCalled();
    });

    it('deletes a specialty that nobody uses', async () => {
      prisma.specialty.findUnique.mockResolvedValue({ id: '1' });
      prisma.doctorSpecialty.count.mockResolvedValue(0);
      prisma.appointment.count.mockResolvedValue(0);

      await expect(service.remove('1')).resolves.toEqual({ deleted: true });
      expect(prisma.specialty.delete).toHaveBeenCalledWith({ where: { id: '1' } });
    });
  });
});

describe('specialty schemas', () => {
  it('create needs a name with at least 2 characters and trims it', () => {
    expect(createSpecialtySchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(createSpecialtySchema.safeParse({}).success).toBe(false);
    expect(createSpecialtySchema.parse({ name: '  Urologie  ' }).name).toBe('Urologie');
  });

  it('update needs at least one field and refuses unknown ones', () => {
    expect(updateSpecialtySchema.safeParse({}).success).toBe(false);
    expect(updateSpecialtySchema.safeParse({ id: 'x' }).success).toBe(false);
    expect(updateSpecialtySchema.safeParse({ description: null }).success).toBe(true);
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
