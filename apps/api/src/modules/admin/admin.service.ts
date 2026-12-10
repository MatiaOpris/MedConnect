import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DoctorApprovalStatus } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  getDoctors() {
    return this.prisma.doctorProfile.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true } },
        specialties: { include: { specialty: true } },
      },
    });
  }

  async getPendingDoctors() {
    return this.prisma.doctorProfile.findMany({
      where: { approvalStatus: DoctorApprovalStatus.PENDING },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true } },
        specialties: { include: { specialty: true } },
      },
    });
  }

  async updateDoctorStatus(doctorId: string, status: DoctorApprovalStatus) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
    });
    if (!doctor) {
      throw new NotFoundException('Medicul nu a fost găsit.');
    }

    return this.prisma.doctorProfile.update({
      where: { id: doctorId },
      data: { approvalStatus: status },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true } } },
    });
  }

  async getDashboardStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [appointmentsToday, totalUsers, totalDoctors, approvedDoctors, pendingDoctors] = await Promise.all([
      this.prisma.appointment.count({
        where: {
          startTime: { gte: today, lt: tomorrow },
        },
      }),
      this.prisma.user.count(),
      this.prisma.doctorProfile.count(),
      this.prisma.doctorProfile.count({
        where: { approvalStatus: DoctorApprovalStatus.APPROVED },
      }),
      this.prisma.doctorProfile.count({ where: { approvalStatus: DoctorApprovalStatus.PENDING } }),
    ]);

    return {
      appointmentsToday,
      totalUsers,
      totalDoctors,
      approvedDoctors,
      pendingDoctors,
    };
  }
}
