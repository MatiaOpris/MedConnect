import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DoctorApprovalStatus } from '@prisma/client';

// Only the fields the admin needs. The password hash must never leave the API.
const doctorUserSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phoneNumber: true,
} as const;

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  // Doctors that registered and wait for approval, the oldest request first
  async getPendingDoctors() {
    return this.prisma.doctorProfile.findMany({
      where: { approvalStatus: DoctorApprovalStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        clinicName: true,
        city: true,
        experienceYears: true,
        consultationFee: true,
        bio: true,
        approvalStatus: true,
        createdAt: true,
        user: { select: doctorUserSelect },
        specialties: { include: { specialty: true } },
      },
    });
  }

  // The admin can approve a doctor or suspend one. A doctor can not go back to PENDING.
  async updateDoctorStatus(doctorId: string, status: DoctorApprovalStatus) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
    });
    if (!doctor) {
      throw new NotFoundException('Doctor not found.');
    }

    return this.prisma.doctorProfile.update({
      where: { id: doctorId },
      data: { approvalStatus: status },
      select: {
        id: true,
        clinicName: true,
        city: true,
        approvalStatus: true,
        user: { select: doctorUserSelect },
      },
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
      // Counted directly: suspended doctors are not waiting for approval
      this.prisma.doctorProfile.count({
        where: { approvalStatus: DoctorApprovalStatus.PENDING },
      }),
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
