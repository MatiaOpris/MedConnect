import { Injectable, NotFoundException } from '@nestjs/common';
import { DayOfWeek } from '@prisma/client';
import { UpdateWeeklyScheduleInput } from '@medconnect/shared';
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

@Injectable()
export class WeeklyScheduleService {
  constructor(private readonly prisma: PrismaService) {}

  private async getDoctorId(userId: string): Promise<string> {
    const doctor = await this.prisma.doctorProfile.findUnique({ where: { userId } });
    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }
    return doctor.id;
  }

  /**
   * Intervalele de lucru ale medicului, sortate luni → duminică, apoi după ora de început.
   * Rândurile vechi cu isBreak = true (create de endpointul anterior) nu sunt expuse: pauzele sunt
   * în afara scopului, iar PUT le respinge, deci un ciclu GET → PUT trebuie să rămână valid.
   */
  async get(userId: string) {
    const doctorId = await this.getDoctorId(userId);
    const slots = await this.prisma.weeklySchedule.findMany({ where: { doctorId, isBreak: false } });
    return this.sort(slots);
  }

  /** Înlocuiește integral programul (inclusiv eventualele pauze vechi), atomic. Programările existente nu sunt afectate. */
  async replace(userId: string, input: UpdateWeeklyScheduleInput) {
    const doctorId = await this.getDoctorId(userId);

    const slots = await this.prisma.$transaction(async (tx) => {
      // Serializează înlocuirile concurente pentru același medic: fără blocare, două PUT-uri simultane
      // ar șterge ambele înainte ca vreunul să insereze, iar programul final ar fi reuniunea lor (cu suprapuneri).
      await tx.$queryRaw`SELECT id FROM doctor_profiles WHERE id = ${doctorId} FOR UPDATE`;
      await tx.weeklySchedule.deleteMany({ where: { doctorId } });
      await tx.weeklySchedule.createMany({
        data: input.slots.map((slot) => ({
          doctorId,
          dayOfWeek: slot.dayOfWeek as DayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
        })),
      });
      return tx.weeklySchedule.findMany({ where: { doctorId } });
    });
    return this.sort(slots);
  }

  private sort<T extends { dayOfWeek: DayOfWeek; startTime: string }>(slots: T[]): T[] {
    return [...slots].sort(
      (a, b) =>
        DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek) ||
        a.startTime.localeCompare(b.startTime),
    );
  }
}
