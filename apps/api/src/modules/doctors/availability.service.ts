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
      include: { weeklySchedules: true, consultationTypes: true, breaks: true },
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

    // Leave days that touch the asked interval
    const leaves = await this.prisma.doctorLeave.findMany({
      where: { doctorId: doctor.id, startDate: { lte: new Date(`${query.to}T00:00:00Z`) }, endDate: { gte: new Date(`${query.from}T00:00:00Z`) } },
    });

    // The breaks are used like the old break rows of the weekly schedule, computeSlots skips the slots that touch them
    const breakRows = doctor.breaks.map((b) => ({ dayOfWeek: b.dayOfWeek, startTime: b.startTime, endTime: b.endTime, isBreak: true }));

    const slots = computeSlots({
      from: query.from,
      to: query.to,
      durationMinutes,
      schedule: [...doctor.weeklySchedules, ...breakRows],
      appointments,
      leaves: leaves.map((l) => ({ startDate: l.startDate.toISOString().slice(0, 10), endDate: l.endDate.toISOString().slice(0, 10) })),
    });

    return { doctorId: doctor.id, type: query.type, durationMinutes, slots };
  }
}
