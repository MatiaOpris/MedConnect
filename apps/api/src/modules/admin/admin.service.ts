import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, DoctorApprovalStatus, Role } from '@prisma/client';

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

  // Counters for the dashboard. Anonymized (deleted) accounts are not counted as users or doctors.
  // The flat fields are the old response shape, still used by the web dashboard.
  async getDashboardStats() {
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [usersByRole, doctorsByStatus, appointmentsByStatus, appointmentsToday, upcoming, reviews] =
      await Promise.all([
        this.prisma.user.groupBy({ by: ['role'], where: { deletedAt: null }, _count: { _all: true } }),
        this.prisma.doctorProfile.groupBy({
          by: ['approvalStatus'],
          where: { user: { deletedAt: null } },
          _count: { _all: true },
        }),
        this.prisma.appointment.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.appointment.count({ where: { startTime: { gte: today, lt: tomorrow } } }),
        // Upcoming: still active and not started yet
        this.prisma.appointment.count({
          where: {
            startTime: { gt: now },
            status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
          },
        }),
        this.prisma.doctorReview.aggregate({ _count: { _all: true }, _avg: { rating: true } }),
      ]);

    const roleCount = (role: Role) => usersByRole.find((row) => row.role === role)?._count._all ?? 0;
    const users = {
      total: usersByRole.reduce((sum, row) => sum + row._count._all, 0),
      patients: roleCount(Role.PATIENT),
      doctors: roleCount(Role.DOCTOR),
      admins: roleCount(Role.ADMIN),
    };

    const doctorCount = (status: DoctorApprovalStatus) =>
      doctorsByStatus.find((row) => row.approvalStatus === status)?._count._all ?? 0;
    const doctors = {
      approved: doctorCount(DoctorApprovalStatus.APPROVED),
      pending: doctorCount(DoctorApprovalStatus.PENDING),
      suspended: doctorCount(DoctorApprovalStatus.SUSPENDED),
    };

    // Every status is present in the response, also the ones with no appointments
    const byStatus = Object.fromEntries(
      Object.values(AppointmentStatus).map((status) => [
        status,
        appointmentsByStatus.find((row) => row.status === status)?._count._all ?? 0,
      ]),
    ) as Record<AppointmentStatus, number>;

    return {
      users,
      doctors,
      appointments: {
        total: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
        upcoming,
        byStatus,
      },
      reviews: { total: reviews._count._all, averageRating: reviews._avg.rating },
      appointmentsToday,
      totalUsers: users.total,
      totalDoctors: doctors.approved + doctors.pending + doctors.suspended,
      approvedDoctors: doctors.approved,
      pendingDoctors: doctors.pending,
    };
  }

  // Newest first. The patient is shown as "Prenume N.", without email or other contact data.
  async listReviews(page: number, limit: number) {
    const [total, reviews] = await Promise.all([
      this.prisma.doctorReview.count(),
      this.prisma.doctorReview.findMany({
        skip: (page - 1) * limit,
        take: limit,
        // The id keeps the order stable between pages
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          doctorId: true,
          doctor: { select: { user: { select: { firstName: true, lastName: true } } } },
          patient: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

    const items = reviews.map(({ doctor, patient, ...review }) => ({
      ...review,
      doctorName: `${doctor.user.firstName} ${doctor.user.lastName}`,
      patientName: `${patient.firstName} ${patient.lastName.charAt(0)}.`,
    }));

    return { items, total, page, limit };
  }

  async deleteReview(reviewId: string) {
    // deleteMany: two admins deleting the same review get a 404, not a Prisma error
    const { count } = await this.prisma.doctorReview.deleteMany({ where: { id: reviewId } });
    if (count === 0) {
      throw new NotFoundException('Recenzia nu a fost găsită.');
    }
    return { deleted: true };
  }
}
