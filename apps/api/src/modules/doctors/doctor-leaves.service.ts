import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LeaveInput, UpdateLeaveInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

interface LeaveRow {
  id: string;
  startDate: Date;
  endDate: Date;
  reason: string | null;
}

// The API talks in "YYYY-MM-DD" strings, the database keeps real dates
const toDto = (row: LeaveRow) => ({
  id: row.id,
  startDate: toDay(row.startDate),
  endDate: toDay(row.endDate),
  reason: row.reason,
});

// Leave days of the logged in doctor, both dates included. The calendar shows no free slots in these days.
@Injectable()
export class DoctorLeavesService {
  constructor(private readonly prisma: PrismaService) {}

  private async getDoctorId(userId: string): Promise<string> {
    const doctor = await this.prisma.doctorProfile.findUnique({ where: { userId } });
    if (!doctor) {
      throw new NotFoundException('Doctor profile not found.');
    }
    return doctor.id;
  }

  async list(userId: string) {
    const doctorId = await this.getDoctorId(userId);
    const leaves = await this.prisma.doctorLeave.findMany({ where: { doctorId }, orderBy: { startDate: 'asc' } });
    return leaves.map(toDto);
  }

  async create(userId: string, input: LeaveInput, today = toDay(new Date())) {
    const doctorId = await this.getDoctorId(userId);
    this.assertNotInThePast(input.endDate, today);

    return this.prisma.$transaction(async (tx) => {
      // Lock the doctor row, so two requests at the same time cannot both pass the overlap check
      await tx.$queryRaw`SELECT id FROM doctor_profiles WHERE id = ${doctorId} FOR UPDATE`;
      await this.assertNoOverlap(tx, doctorId, input.startDate, input.endDate);
      const created = await tx.doctorLeave.create({
        data: { doctorId, startDate: toDate(input.startDate), endDate: toDate(input.endDate), reason: input.reason ?? null },
      });
      return toDto(created);
    });
  }

  async update(userId: string, id: string, input: UpdateLeaveInput, today = toDay(new Date())) {
    const doctorId = await this.getDoctorId(userId);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM doctor_profiles WHERE id = ${doctorId} FOR UPDATE`;
      const current = await tx.doctorLeave.findFirst({ where: { id, doctorId } });
      if (!current) {
        throw new NotFoundException('Leave not found.');
      }

      // The patch can change only one of the dates, so the final values are checked together
      const startDate = input.startDate ?? toDay(current.startDate);
      const endDate = input.endDate ?? toDay(current.endDate);
      if (endDate < startDate) {
        throw new BadRequestException('The end date cannot be before the start date.');
      }
      this.assertNotInThePast(endDate, today);
      await this.assertNoOverlap(tx, doctorId, startDate, endDate, id);

      const updated = await tx.doctorLeave.update({
        where: { id },
        data: {
          startDate: toDate(startDate),
          endDate: toDate(endDate),
          ...(input.reason !== undefined ? { reason: input.reason } : {}),
        },
      });
      return toDto(updated);
    });
  }

  async remove(userId: string, id: string) {
    const doctorId = await this.getDoctorId(userId);
    // deleteMany with the doctor id, so a doctor cannot delete the leave of someone else
    const result = await this.prisma.doctorLeave.deleteMany({ where: { id, doctorId } });
    if (result.count === 0) {
      throw new NotFoundException('Leave not found.');
    }
    return { deleted: true };
  }

  private assertNotInThePast(endDate: string, today: string) {
    if (endDate < today) {
      throw new BadRequestException('A leave cannot end in the past.');
    }
  }

  private async assertNoOverlap(
    tx: Pick<PrismaService, 'doctorLeave'>,
    doctorId: string,
    startDate: string,
    endDate: string,
    exceptId?: string,
  ) {
    const clash = await tx.doctorLeave.findFirst({
      where: {
        doctorId,
        ...(exceptId ? { id: { not: exceptId } } : {}),
        // Two periods overlap when each one starts before the other one ends (dates are included)
        startDate: { lte: toDate(endDate) },
        endDate: { gte: toDate(startDate) },
      },
    });
    if (clash) {
      throw new ConflictException(`The leave overlaps with another leave (${toDay(clash.startDate)} - ${toDay(clash.endDate)}).`);
    }
  }
}
