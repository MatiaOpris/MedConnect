import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DoctorApprovalStatus, Prisma } from '@prisma/client';
import { DoctorSearchInput, UpdateWeeklyScheduleInput } from '@medconnect/shared';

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

    if (city) {
      where.city = { contains: city, mode: 'insensitive' };
    }

    if (specialtyId) {
      where.specialties = {
        some: { specialtyId },
      };
    }

    if (query) {
      where.OR = [
        { user: { firstName: { contains: query, mode: 'insensitive' } } },
        { user: { lastName: { contains: query, mode: 'insensitive' } } },
        { clinicName: { contains: query, mode: 'insensitive' } },
      ];
    }

    const [total, doctors] = await Promise.all([
      this.prisma.doctorProfile.count({ where }),
      this.prisma.doctorProfile.findMany({
        where,
        skip,
        take: limit,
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
