import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DoctorApprovalStatus, Prisma } from '@prisma/client';
import { DoctorSearchInput, UpdateWeeklyScheduleInput } from '@medconnect/shared';

/** Prisma nu escapează wildcard-urile LIKE din `contains`: "%" ar potrivi orice, "_" orice caracter. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class DoctorsService {
  constructor(private prisma: PrismaService) {}

  async searchDoctors(filters: DoctorSearchInput) {
    const { query, specialtyId, city, page = 1, limit = 10 } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.DoctorProfileWhereInput = {
      // Critical Rule from Sprint 2: unapproved or suspended doctors do NOT appear in search
      approvalStatus: DoctorApprovalStatus.APPROVED,
    };

    const cityFilter = city?.trim();
    if (cityFilter) {
      where.city = { contains: escapeLike(cityFilter), mode: 'insensitive' };
    }

    const specialtyFilter = specialtyId?.trim();
    if (specialtyFilter) {
      where.specialties = {
        some: { specialtyId: specialtyFilter },
      };
    }

    // Fiecare cuvânt din căutare trebuie să se regăsească în prenume, nume sau clinică,
    // deci "Ion Popescu" găsește un medic cu prenumele Ion și numele Popescu.
    // Titlul "Dr." / "Dr" este ignorat.
    const nameTokens = (query ?? '')
      .split(/\s+/)
      .filter((token) => token.length > 0 && !/^dr\.?$/i.test(token))
      .map(escapeLike);
    if (nameTokens.length > 0) {
      where.AND = nameTokens.map((token) => ({
        OR: [
          { user: { firstName: { contains: token, mode: 'insensitive' as const } } },
          { user: { lastName: { contains: token, mode: 'insensitive' as const } } },
          { clinicName: { contains: token, mode: 'insensitive' as const } },
        ],
      }));
    }

    const [total, doctors] = await Promise.all([
      this.prisma.doctorProfile.count({ where }),
      this.prisma.doctorProfile.findMany({
        where,
        skip,
        take: limit,
        // Ordine stabilă, altfel paginarea poate repeta sau sări medici între pagini
        orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }, { id: 'asc' }],
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          specialties: {
            include: { specialty: true },
          },
          consultationTypes: true,
          weeklySchedules: true,
        },
      }),
    ]);

    return {
      data: doctors,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getDoctorProfile(doctorId: string) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true },
        },
        specialties: {
          include: { specialty: true },
        },
        consultationTypes: true,
        weeklySchedules: true,
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            patient: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }

    return doctor;
  }

  async updateSchedule(userId: string, data: UpdateWeeklyScheduleInput) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { userId },
    });
    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }

    // Replace schedule slots in a transaction
    return this.prisma.$transaction(async (tx) => {
      await tx.weeklySchedule.deleteMany({
        where: { doctorId: doctor.id },
      });

      return tx.weeklySchedule.createMany({
        data: data.slots.map((slot) => ({
          doctorId: doctor.id,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          isBreak: slot.isBreak ?? false,
        })),
      });
    });
  }
}
