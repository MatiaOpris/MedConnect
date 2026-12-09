import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { UpdateSpecialtyInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

const NAME_TAKEN_MESSAGE = 'A specialty with this name already exists.';

const isUniqueViolation = (error: unknown) => (error as { code?: string } | null)?.code === 'P2002';

@Injectable()
export class SpecialtiesService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.specialty.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string) {
    return this.prisma.specialty.findUnique({
      where: { id },
    });
  }

  async create(name: string, description?: string) {
    await this.assertNameFree(name);
    try {
      return await this.prisma.specialty.create({
        data: { name, description },
      });
    } catch (error) {
      // Two admins adding the same name at once: the unique index catches the second one
      if (isUniqueViolation(error)) throw new ConflictException(NAME_TAKEN_MESSAGE);
      throw error;
    }
  }

  async update(id: string, input: UpdateSpecialtyInput) {
    await this.getOrFail(id);
    if (input.name !== undefined) {
      await this.assertNameFree(input.name, id);
    }
    try {
      return await this.prisma.specialty.update({ where: { id }, data: input });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(NAME_TAKEN_MESSAGE);
      throw error;
    }
  }

  // A specialty that doctors or appointments use cannot be deleted, it would break their data
  async remove(id: string) {
    await this.getOrFail(id);

    const [doctors, appointments] = await Promise.all([
      this.prisma.doctorSpecialty.count({ where: { specialtyId: id } }),
      this.prisma.appointment.count({ where: { specialtyId: id } }),
    ]);
    if (doctors > 0 || appointments > 0) {
      throw new ConflictException('This specialty is used by doctors or appointments and cannot be deleted.');
    }

    await this.prisma.specialty.delete({ where: { id } });
    return { deleted: true };
  }

  private async getOrFail(id: string) {
    const specialty = await this.prisma.specialty.findUnique({ where: { id } });
    if (!specialty) {
      throw new NotFoundException('Specialty not found.');
    }
    return specialty;
  }

  // "cardiologie" and "Cardiologie" are the same name for the users
  private async assertNameFree(name: string, exceptId?: string) {
    const existing = await this.prisma.specialty.findFirst({
      where: {
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (existing) {
      throw new ConflictException(NAME_TAKEN_MESSAGE);
    }
  }
}
