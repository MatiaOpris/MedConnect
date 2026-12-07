import { Injectable, NotFoundException } from '@nestjs/common';
import type { UpdateProfileInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        role: true,
        gdprConsent: true,
        createdAt: true,
        medicalRecord: true,
        doctorProfile: {
          include: {
            specialties: { include: { specialty: true } },
            consultationTypes: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Utilizatorul nu a fost găsit.');
    }

    return user;
  }

  async updateContactInfo(userId: string, data: UpdateProfileInput) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Utilizatorul nu a fost găsit.');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        role: true,
      },
    });
  }

  async exportUserData(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        role: true,
        gdprConsent: true,
        createdAt: true,
        medicalRecord: true,
        appointments: {
          orderBy: { startTime: 'desc' },
          select: {
            id: true,
            type: true,
            status: true,
            startTime: true,
            endTime: true,
            price: true,
            cancellationReason: true,
            specialty: { select: { name: true } },
            consultationNote: { select: { diagnosis: true, recommendations: true, aiSummary: true } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Utilizatorul nu a fost găsit.');
    }

    return { exportedAt: new Date().toISOString(), ...user };
  }

  async deleteAccount(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Utilizatorul nu a fost găsit.');
    }
    // Relațiile (profil medic, dosar, programări, recenzii) se șterg în cascadă.
    await this.prisma.user.delete({ where: { id: userId } });
    return { success: true };
  }

  async updateMedicalRecord(patientId: string, data: { allergies: string[]; chronicConditions: string[]; currentMedications: string[] }) {
    return this.prisma.medicalRecord.upsert({
      where: { patientId },
      update: data,
      create: { patientId, ...data },
    });
  }
}
