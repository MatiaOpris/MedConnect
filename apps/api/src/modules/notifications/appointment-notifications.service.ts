import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppointmentStatus } from '@prisma/client';
import PgBoss from 'pg-boss';
import { createHash } from 'node:crypto';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from './email.service';

export const REMINDER_QUEUE = 'appointment-reminder';
export const REMINDER_HOURS = [24, 1];

export interface ReminderJobData {
  appointmentId: string;
  hoursLeft: number;
  startTime: string; // start of the appointment when the job was planned
}

const CLINIC_TIME_ZONE = 'Europe/Bucharest';

// Date and time shown in the emails, always in the clinic time zone (not the server one)
export function formatDateTime(date: Date) {
  return {
    date: date.toLocaleDateString('en-GB', { timeZone: CLINIC_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' }),
    time: date.toLocaleTimeString('en-GB', { timeZone: CLINIC_TIME_ZONE, hour: '2-digit', minute: '2-digit', hour12: false }),
  };
}

// Stable UUID (version 5 layout) for a reminder key, so the same reminder is always the same pg-boss job
export function reminderJobId(key: string): string {
  const hex = createHash('sha1').update(`${REMINDER_QUEUE}:${key}`).digest('hex').slice(0, 32).split('');
  hex[12] = '5';
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  const h = hex.join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

// Sends the confirmation email and plans the reminders (24h and 1h before) with pg-boss.
// Reminders are not deleted when an appointment is cancelled. Instead the job checks the
// status again when it runs and does nothing if the appointment is not CONFIRMED anymore.
@Injectable()
export class AppointmentNotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AppointmentNotificationsService.name);
  private boss?: PgBoss;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  async onModuleInit() {
    // Off in tests, so unit and integration tests do not start workers
    const enabled = this.config.get<string>('REMINDERS_ENABLED') ?? (process.env.NODE_ENV === 'test' ? 'false' : 'true');
    const databaseUrl = this.config.get<string>('DATABASE_URL');
    if (enabled === 'false' || !databaseUrl) {
      this.logger.warn('Appointment reminders are disabled');
      return;
    }

    try {
      // pg-boss does not know the prisma "schema" parameter, it keeps its own tables in the "pgboss" schema
      const url = new URL(databaseUrl);
      url.searchParams.delete('schema');

      const boss = new PgBoss(url.toString());
      boss.on('error', (error) => this.logger.error(`pg-boss error: ${error.message}`));
      await boss.start();
      await boss.createQueue(REMINDER_QUEUE);
      await boss.work<ReminderJobData>(REMINDER_QUEUE, async (jobs) => {
        for (const job of jobs) await this.handleReminder(job.data);
      });
      this.boss = boss;
    } catch (error) {
      // The API should still work if the job queue cannot start, only the reminders are lost
      this.logger.error(`Could not start the reminder queue: ${(error as Error).message}`);
    }
  }

  async onModuleDestroy() {
    await this.boss?.stop();
  }

  // Called after a doctor confirms an appointment. Never throws, a mail problem must not undo the confirmation.
  async notifyConfirmed(appointmentId: string) {
    try {
      const appointment = await this.loadAppointment(appointmentId);
      if (!appointment) return;

      const { date, time } = formatDateTime(appointment.startTime);
      await this.email.sendAppointmentConfirmation(appointment.patient.email, {
        patientName: appointment.patient.firstName,
        doctorName: `Dr. ${appointment.doctor.user.lastName}`,
        date,
        time,
        type: appointment.type === 'ONLINE' ? 'online' : 'in person',
        videoUrl: appointment.videoRoomUrl ?? undefined,
      });
    } catch (error) {
      this.logger.error(`Confirmation email failed for appointment ${appointmentId}: ${(error as Error).message}`);
    }

    await this.scheduleReminders(appointmentId);
  }

  // Doctor changes are sent after the database update so the message reflects the saved state.
  // Email failures are logged and do not roll back an appointment change.
  async notifyDoctorChanged(appointmentId: string, previousStart?: Date) {
    try {
      const appointment = await this.loadAppointment(appointmentId);
      if (!appointment) return;

      const changedAt = previousStart ?? appointment.startTime;
      if (changedAt.getTime() <= Date.now()) return;

      const { date, time } = formatDateTime(changedAt);
      const newDateTime = previousStart ? formatDateTime(appointment.startTime) : undefined;
      await this.email.sendDoctorAppointmentChangeNotification(appointment.patient.email, {
        patientName: appointment.patient.firstName,
        doctorName: `Dr. ${appointment.doctor.user.lastName}`,
        change: appointment.status === AppointmentStatus.REJECTED ? 'rejected'
          : appointment.status === AppointmentStatus.CANCELLED ? 'cancelled'
            : 'rescheduled',
        date,
        time,
        newDate: newDateTime?.date,
        newTime: newDateTime?.time,
        reason: appointment.cancellationReason ?? undefined,
        type: appointment.type === 'ONLINE' ? 'online' : 'la cabinet',
        videoUrl: appointment.videoRoomUrl ?? undefined,
      });
    } catch (error) {
      this.logger.error(`Appointment change email failed for appointment ${appointmentId}: ${(error as Error).message}`);
    }
  }

  async scheduleReminders(appointmentId: string, now = new Date()) {
    if (!this.boss) return;
    try {
      const appointment = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
      if (!appointment) return;

      for (const hoursLeft of REMINDER_HOURS) {
        const sendAt = new Date(appointment.startTime.getTime() - hoursLeft * 60 * 60 * 1000);
        if (sendAt.getTime() <= now.getTime()) continue; // too late for this reminder
        // The start time is part of the key, so a rescheduled appointment gets new jobs
        const key = `${appointmentId}:${appointment.startTime.getTime()}:${hoursLeft}`;
        await this.boss.send(
          REMINDER_QUEUE,
          { appointmentId, hoursLeft, startTime: appointment.startTime.toISOString() } satisfies ReminderJobData,
          // On a "standard" queue pg-boss does not deduplicate by singletonKey, so the job id is
          // derived from the same key: pg-boss inserts with ON CONFLICT DO NOTHING, which means
          // confirming the same slot again (e.g. moved away and back, then reconfirmed) never
          // creates a second reminder for it.
          { startAfter: sendAt, singletonKey: key, id: reminderJobId(key) },
        );
      }
    } catch (error) {
      this.logger.error(`Could not schedule reminders for appointment ${appointmentId}: ${(error as Error).message}`);
    }
  }

  // Runs when a reminder job is due. Returns true if an email was sent.
  async handleReminder(data: ReminderJobData, now = new Date()): Promise<boolean> {
    const appointment = await this.loadAppointment(data.appointmentId);
    if (!appointment || appointment.status !== AppointmentStatus.CONFIRMED || appointment.startTime <= now) {
      return false; // cancelled, rejected or already over
    }
    if (appointment.startTime.toISOString() !== data.startTime) {
      return false; // the appointment was moved, the jobs for the new time are separate
    }

    const { date, time } = formatDateTime(appointment.startTime);
    // If this throws, pg-boss retries the job
    await this.email.sendAppointmentReminder(appointment.patient.email, {
      patientName: appointment.patient.firstName,
      doctorName: `Dr. ${appointment.doctor.user.lastName}`,
      hoursLeft: data.hoursLeft,
      date,
      time,
      videoUrl: appointment.videoRoomUrl ?? undefined,
    });
    return true;
  }

  private loadAppointment(id: string) {
    return this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: { select: { email: true, firstName: true } },
        doctor: { include: { user: { select: { lastName: true } } } },
      },
    });
  }
}
