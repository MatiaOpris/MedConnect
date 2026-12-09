import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DayOfWeek } from '@prisma/client';
import { BreakInput, UpdateBreakInput } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';

const DAY_ORDER: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

// "HH:mm" strings compare correctly as text
const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart < bEnd && aEnd > bStart;

// Daily breaks of the logged in doctor (lunch, for example). The calendar does not offer slots in a break.
@Injectable()
export class DoctorBreaksService {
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
    const breaks = await this.prisma.doctorBreak.findMany({ where: { doctorId } });
    return this.sort(breaks);
  }

  async create(userId: string, input: BreakInput) {
    const doctorId = await this.getDoctorId(userId);

    return this.prisma.$transaction(async (tx) => {
      // Lock the doctor row, so two requests at the same time cannot both pass the overlap check
      await tx.$queryRaw`SELECT id FROM doctor_profiles WHERE id = ${doctorId} FOR UPDATE`;
      await this.assertNoOverlap(tx, doctorId, input.dayOfWeek as DayOfWeek, input.startTime, input.endTime);
      return tx.doctorBreak.create({
        data: { doctorId, dayOfWeek: input.dayOfWeek as DayOfWeek, startTime: input.startTime, endTime: input.endTime },
      });
    });
  }

  async update(userId: string, id: string, input: UpdateBreakInput) {
    const doctorId = await this.getDoctorId(userId);

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM doctor_profiles WHERE id = ${doctorId} FOR UPDATE`;
      const current = await tx.doctorBreak.findFirst({ where: { id, doctorId } });
      if (!current) {
        throw new NotFoundException('Break not found.');
      }

      // The patch can change only one of the fields, so the final values are checked together
      const dayOfWeek = (input.dayOfWeek as DayOfWeek | undefined) ?? current.dayOfWeek;
      const startTime = input.startTime ?? current.startTime;
      const endTime = input.endTime ?? current.endTime;
      if (endTime <= startTime) {
        throw new BadRequestException('The end time must be after the start time.');
      }
      await this.assertNoOverlap(tx, doctorId, dayOfWeek, startTime, endTime, id);

      return tx.doctorBreak.update({ where: { id }, data: { dayOfWeek, startTime, endTime } });
    });
  }

  async remove(userId: string, id: string) {
    const doctorId = await this.getDoctorId(userId);
    // deleteMany with the doctor id, so a doctor cannot delete the break of someone else
    const result = await this.prisma.doctorBreak.deleteMany({ where: { id, doctorId } });
    if (result.count === 0) {
      throw new NotFoundException('Break not found.');
    }
    return { deleted: true };
  }

  private async assertNoOverlap(
    tx: Pick<PrismaService, 'doctorBreak'>,
    doctorId: string,
    dayOfWeek: DayOfWeek,
    startTime: string,
    endTime: string,
    exceptId?: string,
  ) {
    const sameDay = await tx.doctorBreak.findMany({ where: { doctorId, dayOfWeek } });
    const clash = sameDay.find((b) => b.id !== exceptId && overlaps(startTime, endTime, b.startTime, b.endTime));
    if (clash) {
      throw new ConflictException(`The break overlaps with another break (${clash.startTime} - ${clash.endTime}).`);
    }
  }

  private sort<T extends { dayOfWeek: DayOfWeek; startTime: string }>(rows: T[]): T[] {
    return [...rows].sort(
      (a, b) => DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek) || a.startTime.localeCompare(b.startTime),
    );
  }
}
