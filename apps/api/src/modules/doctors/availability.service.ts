import { Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, ConsultationType, DoctorApprovalStatus } from '@prisma/client';
import { AvailabilityQueryInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';
import { CLINIC_TIME_ZONE, computeSlots, localToUtc } from './availability';

// Same default as createAppointment uses when the doctor has no config for the type
const DEFAULT_DURATION_MINUTES = 30;

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  async getAvailability(doctorId: string, query: AvailabilityQueryInput) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: { weeklySchedules: true, consultationTypes: true },
    });
    if (!doctor || doctor.approvalStatus !== DoctorApprovalStatus.APPROVED) {
      throw new NotFoundException('Doctor not found.');
    }

    const durationMinutes =
      doctor.consultationTypes.find((t) => t.type === (query.type as ConsultationType))?.durationMinutes ??
      DEFAULT_DURATION_MINUTES;

    // Appointments that still block the calendar (cancelled and rejected ones free the slot)
    const rangeStart = localToUtc(query.from, 0, CLINIC_TIME_ZONE);
    const rangeEnd = localToUtc(query.to, 24 * 60, CLINIC_TIME_ZONE);
    const appointments = await this.prisma.appointment.findMany({
      where: {
        doctorId: doctor.id,
        status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        startTime: { lt: rangeEnd },
        endTime: { gt: rangeStart },
      },
      select: { startTime: true, endTime: true },
    });

    const slots = computeSlots({
      from: query.from,
      to: query.to,
      durationMinutes,
      schedule: doctor.weeklySchedules,
      appointments,
    });

    return { doctorId: doctor.id, type: query.type, durationMinutes, slots };
  }
}
