import { Injectable, NotFoundException } from '@nestjs/common';
import { UpdateDoctorProfileInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

const profileInclude = {
  user: { select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true } },
  specialties: { include: { specialty: true } },
  consultationTypes: true,
} as const;

// Profile of the logged in doctor. The profile row is created at registration,
// so here we only read it and edit it. Only the owner can reach it because
// the user id always comes from the JWT, never from the URL.
@Injectable()
export class DoctorProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getMine(userId: string) {
    const profile = await this.prisma.doctorProfile.findUnique({
      where: { userId },
      include: profileInclude,
    });
    if (!profile) {
      throw new NotFoundException('Doctor profile not found.');
    }
    return profile;
  }

  async updateMine(userId: string, input: UpdateDoctorProfileInput) {
    const existing = await this.prisma.doctorProfile.findUnique({ where: { userId } });
    if (!existing) {
      throw new NotFoundException('Doctor profile not found.');
    }
    return this.prisma.doctorProfile.update({
      where: { id: existing.id },
      data: input,
      include: profileInclude,
    });
  }
}
