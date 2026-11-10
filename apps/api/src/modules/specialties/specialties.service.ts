import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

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
    return this.prisma.specialty.create({
      data: { name, description },
    });
  }
}
