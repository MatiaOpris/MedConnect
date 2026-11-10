import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { ConsultationTypeInput, UpdateConsultationTypeInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

/** Tipurile de consultație (cu durată și preț) ale medicului autentificat. */
@Injectable()
export class ConsultationTypesService {
  constructor(private prisma: PrismaService) {}

  private async getDoctorId(userId: string): Promise<string> {
    const profile = await this.prisma.doctorProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }
    return profile.id;
  }

  /** Caută un tip doar printre cele ale medicului; pentru ale altora răspunde ca și cum nu există. */
  private async getOwnedType(userId: string, id: string) {
    const doctorId = await this.getDoctorId(userId);
    const consultationType = await this.prisma.doctorConsultationType.findFirst({
      where: { id, doctorId },
    });
    if (!consultationType) {
      throw new NotFoundException('Tipul de consultație nu a fost găsit.');
    }
    return consultationType;
  }

  async list(userId: string) {
    const doctorId = await this.getDoctorId(userId);
    return this.prisma.doctorConsultationType.findMany({
      where: { doctorId },
      orderBy: { type: 'asc' },
    });
  }

  async create(userId: string, input: ConsultationTypeInput) {
    const doctorId = await this.getDoctorId(userId);

    const existing = await this.prisma.doctorConsultationType.findUnique({
      where: { doctorId_type: { doctorId, type: input.type } },
    });
    if (existing) {
      throw new ConflictException(
        `Aveți deja un tip de consultație ${input.type}. Modificați-l în loc să creați unul nou.`,
      );
    }

    return this.prisma.doctorConsultationType.create({
      data: {
        doctorId,
        type: input.type,
        durationMinutes: input.durationMinutes,
        price: input.price,
      },
    });
  }

  async update(userId: string, id: string, input: UpdateConsultationTypeInput) {
    await this.getOwnedType(userId, id);

    // Programările deja făcute își păstrează intervalul; durata nouă se aplică celor viitoare.
    return this.prisma.doctorConsultationType.update({
      where: { id },
      data: {
        ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
        ...(input.price !== undefined ? { price: input.price } : {}),
      },
    });
  }

  async remove(userId: string, id: string) {
    const consultationType = await this.getOwnedType(userId, id);

    const upcoming = await this.prisma.appointment.count({
      where: {
        doctorId: consultationType.doctorId,
        type: consultationType.type,
        startTime: { gte: new Date() },
        status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
      },
    });
    if (upcoming > 0) {
      throw new ConflictException(
        `Tipul de consultație are ${upcoming} programări viitoare active. Anulați-le sau finalizați-le înainte de ștergere.`,
      );
    }

    await this.prisma.doctorConsultationType.delete({ where: { id } });
    return { deleted: true };
  }
}
