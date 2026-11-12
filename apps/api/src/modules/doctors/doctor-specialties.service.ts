import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

// Specialties of the logged in doctor. The doctor can only pick from the
// existing list (specialties table), he cannot invent new ones.
@Injectable()
export class DoctorSpecialtiesService {
  constructor(private readonly prisma: PrismaService) {}

  private async getDoctorId(userId: string): Promise<string> {
    const doctor = await this.prisma.doctorProfile.findUnique({ where: { userId } });
    if (!doctor) {
      throw new NotFoundException('Doctor profile not found.');
    }
    return doctor.id;
  }

  async list(userId: string) {
    const doctorId = await this.getDoctorId(userId);
    const rows = await this.prisma.doctorSpecialty.findMany({
      where: { doctorId },
      include: { specialty: true },
    });
    return rows.map((row) => row.specialty).sort((a, b) => a.name.localeCompare(b.name));
  }

  async add(userId: string, specialtyId: string) {
    const doctorId = await this.getDoctorId(userId);

    const specialty = await this.prisma.specialty.findUnique({ where: { id: specialtyId } });
    if (!specialty) {
      throw new NotFoundException('Specialty not found.');
    }

    const existing = await this.prisma.doctorSpecialty.findUnique({
      where: { doctorId_specialtyId: { doctorId, specialtyId } },
    });
    if (existing) {
      throw new ConflictException('You already have this specialty.');
    }

    await this.prisma.doctorSpecialty.create({ data: { doctorId, specialtyId } });
    return this.list(userId);
  }

  async remove(userId: string, specialtyId: string) {
    const doctorId = await this.getDoctorId(userId);

    const current = await this.prisma.doctorSpecialty.findMany({ where: { doctorId } });
    if (!current.some((row) => row.specialtyId === specialtyId)) {
      throw new NotFoundException('You do not have this specialty.');
    }
    // A doctor without any specialty cannot be found in search and cannot get appointments
    if (current.length === 1) {
      throw new BadRequestException('A doctor must keep at least one specialty.');
    }

    await this.prisma.doctorSpecialty.delete({
      where: { doctorId_specialtyId: { doctorId, specialtyId } },
    });
    return this.list(userId);
  }
}
