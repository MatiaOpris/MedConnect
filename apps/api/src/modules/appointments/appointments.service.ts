import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, ConsultationType, DoctorApprovalStatus } from '@prisma/client';
import { APPOINTMENT_ROOM_PREFIX, CreateAppointmentInput, ConsultationNoteInput, getAppointmentVideoRoomName, VIDEO_EARLY_JOIN_MINUTES } from '@medconnect/shared';
import { VideoService } from '../video/video.service';
import { AppointmentNotificationsService } from '../notifications/appointment-notifications.service';
import { fitsWeeklySchedule } from './appointment-schedule';

// What the patient may see from a note. clinicalNotes is never included.
const PATIENT_NOTE_SELECT = {
  diagnosis: true,
  recommendations: true,
  aiSummary: true,
  createdAt: true,
  updatedAt: true,
} as const;

const OVERLAP = 'Intervalul orar selectat se suprapune cu o altă programare existentă a medicului.';
const OUTSIDE_SCHEDULE = 'Intervalul ales este în afara programului de lucru al medicului.';
const SPECIALTY_NOT_OFFERED = 'Specialitatea selectată nu este oferită de acest medic.';

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDING: 'în așteptare',
  CONFIRMED: 'confirmată',
  REJECTED: 'refuzată',
  CANCELLED: 'anulată',
  COMPLETED: 'finalizată',
};

// The exclusion constraint in the database stops a second request for the same interval
function toOverlapConflict(error: unknown): unknown {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('no_overlapping_appointments') || message.includes('23P01')) {
    return new ConflictException(OVERLAP);
  }
  return error;
}

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private videoService: VideoService,
    private notifications: AppointmentNotificationsService,
  ) {}

  async createAppointment(patientUserId: string, data: CreateAppointmentInput) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: data.doctorId },
      include: {
        consultationTypes: true,
        specialties: { select: { specialtyId: true } },
        weeklySchedules: true,
      },
    });

    if (!doctor || doctor.approvalStatus !== DoctorApprovalStatus.APPROVED) {
      throw new BadRequestException('Medicul selectat nu este disponibil sau aprobat.');
    }

    // Checked here so an unknown specialty gives a clear 400 instead of a foreign key error
    if (!doctor.specialties.some((s) => s.specialtyId === data.specialtyId)) {
      throw new BadRequestException(SPECIALTY_NOT_OFFERED);
    }

    const typeConfig = doctor.consultationTypes.find((t) => t.type === data.type);
    const durationMinutes = typeConfig ? typeConfig.durationMinutes : 30;
    const price = typeConfig ? typeConfig.price : doctor.consultationFee;

    const startTime = new Date(data.startTime);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Nu se pot face programări în trecut.');
    }
    const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

    if (!fitsWeeklySchedule(startTime, endTime, doctor.weeklySchedules)) {
      throw new BadRequestException(OUTSIDE_SCHEDULE);
    }

    // Pre-check for overlapping appointments to fail fast before database transaction
    const overlapping = await this.prisma.appointment.findFirst({
      where: {
        doctorId: doctor.id,
        status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        OR: [
          {
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
        ],
      },
    });

    if (overlapping) {
      throw new ConflictException(OVERLAP);
    }

    // The room is created only after every check passed, right before the insert, so a rejected request
    // leaves no room behind. If the insert itself loses a race, the room is unused and expires at endTime.
    let videoRoomUrl: string | undefined = undefined;
    if (data.type === ConsultationType.ONLINE) {
      videoRoomUrl = await this.createVideoRoomUrl(doctor.id, endTime);
    }

    // Atomic insert wrapped in a transaction - Postgres GiST exclusion constraint guarantees no race conditions
    try {
      return await this.prisma.$transaction(async (tx) => {
        return tx.appointment.create({
          data: {
            patientId: patientUserId,
            doctorId: doctor.id,
            specialtyId: data.specialtyId,
            type: data.type,
            status: AppointmentStatus.PENDING,
            startTime,
            endTime,
            price,
            videoRoomUrl,
          },
          include: {
            doctor: {
              include: { user: { select: { firstName: true, lastName: true, email: true } } },
            },
            specialty: true,
          },
        });
      });
    } catch (error) {
      throw toOverlapConflict(error);
    }
  }

  async confirmAppointment(appointmentId: string, doctorUserId: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertPending(appointment.status, 'confirmată');
    if (appointment.startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Nu se poate confirma o programare care a început deja.');
    }
    const confirmed = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.CONFIRMED },
    });
    // Confirmation email and reminders, this never throws
    await this.notifications.notifyConfirmed(confirmed.id);
    return confirmed;
  }

  async rejectAppointment(appointmentId: string, doctorUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertPending(appointment.status, 'refuzată');
    const rejected = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.REJECTED,
        cancellationReason: reason || 'Refuzat de medic',
      },
    });
    await this.notifications.notifyDoctorChanged(appointment.id);
    return rejected;
  }

  async cancelAppointmentAsDoctor(appointmentId: string, doctorUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertChangeable(appointment, 'cancelled');

    const cancelled = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason || 'Anulată de medic',
      },
    });
    await this.notifications.notifyDoctorChanged(appointment.id);
    return cancelled;
  }

  async rescheduleAppointmentAsDoctor(appointmentId: string, doctorUserId: string, newStart: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertChangeable(appointment, 'rescheduled');

    const startTime = new Date(newStart);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Noua dată trebuie să fie în viitor.');
    }
    const duration = appointment.endTime.getTime() - appointment.startTime.getTime();
    const endTime = new Date(startTime.getTime() + duration);
    const overlapping = await this.prisma.appointment.findFirst({
      where: {
        id: { not: appointment.id },
        doctorId: appointment.doctorId,
        status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
    if (overlapping) {
      throw new ConflictException('Intervalul selectat se suprapune cu o altă programare a medicului.');
    }

    try {
      const updated = await this.prisma.appointment.update({
        where: { id: appointment.id },
        data: { startTime, endTime },
      });
      await this.notifications.notifyDoctorChanged(appointment.id, appointment.startTime);
      return updated;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('no_overlapping_appointments') || message.includes('23P01')) {
        throw new ConflictException('Intervalul selectat se suprapune cu o altă programare a medicului.');
      }
      throw error;
    }
  }

  // The patient cancels their own appointment (pending or confirmed, and not started yet).
  // The status check in the reminder job means no more reminders are sent after this.
  async cancelAppointment(appointmentId: string, patientUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForPatient(appointmentId, patientUserId);
    this.assertChangeable(appointment, 'anulată');

    return this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason || 'Cancelled by the patient',
      },
    });
  }

  // The patient moves their own appointment to another time. The length stays the same.
  // The appointment goes back to PENDING, because the doctor has to confirm the new time.
  async rescheduleAppointment(appointmentId: string, patientUserId: string, newStart: string) {
    const appointment = await this.findAppointmentForPatient(appointmentId, patientUserId);
    this.assertChangeable(appointment, 'reprogramată');

    const startTime = new Date(newStart);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('Noua oră trebuie să fie în viitor.');
    }
    const endTime = new Date(startTime.getTime() + (appointment.endTime.getTime() - appointment.startTime.getTime()));

    const schedule = await this.prisma.weeklySchedule.findMany({ where: { doctorId: appointment.doctorId } });
    if (!fitsWeeklySchedule(startTime, endTime, schedule)) {
      throw new BadRequestException(OUTSIDE_SCHEDULE);
    }

    // Same rule as when creating: no overlap with other active appointments of the doctor (this one is ignored)
    const overlapping = await this.prisma.appointment.findFirst({
      where: {
        id: { not: appointment.id },
        doctorId: appointment.doctorId,
        status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });
    if (overlapping) {
      throw new ConflictException(OVERLAP);
    }

    // The old room expires at the old end time, so an online appointment gets a new room for the new interval.
    // If the room cannot be created the error goes up and the appointment is left unchanged.
    const videoRoomUrl = appointment.type === ConsultationType.ONLINE
      ? await this.createVideoRoomUrl(appointment.doctorId, endTime)
      : undefined;

    try {
      return await this.prisma.appointment.update({
        where: { id: appointment.id },
        data: { startTime, endTime, status: AppointmentStatus.PENDING, ...(videoRoomUrl ? { videoRoomUrl } : {}) },
      });
    } catch (error) {
      // Two requests for the same time at once: the exclusion constraint in the database stops the second one
      throw toOverlapConflict(error);
    }
  }

  async getPatientAppointments(patientUserId: string) {
    return this.prisma.appointment.findMany({
      where: { patientId: patientUserId },
      orderBy: { startTime: 'desc' },
      include: {
        doctor: {
          include: {
            user: { select: { firstName: true, lastName: true, email: true } },
            specialties: { include: { specialty: true } },
            consultationTypes: true,
          },
        },
        specialty: true,
        consultationNote: { select: PATIENT_NOTE_SELECT },
      },
    });
  }

  async getDoctorAppointments(doctorUserId: string) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { userId: doctorUserId },
    });
    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }

    return this.prisma.appointment.findMany({
      where: { doctorId: doctor.id },
      orderBy: { startTime: 'asc' },
      include: {
        patient: {
          select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true },
        },
        specialty: true,
        consultationNote: true,
      },
    });
  }

  async joinVideoAppointment(appointmentId: string, userId: string) {
    const userName = { firstName: true, lastName: true } as const;
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, OR: [{ patientId: userId }, { doctor: { userId } }] },
      select: {
        patientId: true, status: true, type: true, startTime: true, endTime: true, videoRoomUrl: true,
        patient: { select: userName },
        doctor: { select: { user: { select: userName } } },
      },
    });
    if (!appointment) throw new NotFoundException('Programarea nu a fost găsită.');

    const now = Date.now();
    const joinableStatus = appointment.status === AppointmentStatus.CONFIRMED || appointment.status === AppointmentStatus.COMPLETED;
    if (appointment.type !== ConsultationType.ONLINE || !joinableStatus ||
        now < appointment.startTime.getTime() - VIDEO_EARLY_JOIN_MINUTES * 60_000 || now >= appointment.endTime.getTime()) {
      throw new ForbiddenException('Videoconsultația este disponibilă doar în intervalul programării online confirmate.');
    }

    const roomName = getAppointmentVideoRoomName(appointment.videoRoomUrl);
    if (!roomName) throw new NotFoundException('Camera video nu este disponibilă pentru această programare.');

    const participant = appointment.patientId === userId ? appointment.patient : appointment.doctor.user;
    return this.videoService.createJoinToken(roomName, `${participant.firstName} ${participant.lastName}`.trim(), appointment.endTime);
  }

  async addConsultationNote(
    appointmentId: string,
    doctorUserId: string,
    data: ConsultationNoteInput,
  ) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);

    if (appointment.status !== AppointmentStatus.CONFIRMED && appointment.status !== AppointmentStatus.COMPLETED) {
      throw new ConflictException(`A note cannot be saved because the appointment is ${appointment.status.toLowerCase()}.`);
    }
    if (appointment.startTime.getTime() > Date.now()) {
      throw new BadRequestException('A note cannot be saved before the appointment starts.');
    }

    // The note and the CONFIRMED -> COMPLETED change are saved together; aiSummary is reset to null unless the request carries one (a stale summary must not survive an edit)
    return this.prisma.$transaction(async (tx) => {
      const note = await tx.consultationNote.upsert({
        where: { appointmentId: appointment.id },
        update: {
          diagnosis: data.diagnosis,
          clinicalNotes: data.clinicalNotes,
          recommendations: data.recommendations,
          aiSummary: data.aiSummary ?? null,
        },
        create: {
          appointmentId: appointment.id,
          diagnosis: data.diagnosis,
          clinicalNotes: data.clinicalNotes,
          recommendations: data.recommendations,
          aiSummary: data.aiSummary ?? null,
        },
      });
      if (appointment.status === AppointmentStatus.CONFIRMED) {
        await tx.appointment.update({
          where: { id: appointment.id },
          data: { status: AppointmentStatus.COMPLETED },
        });
      }
      return note;
    });
  }

  // The doctor of the appointment gets the full note, the patient gets it without clinicalNotes
  async getConsultationNote(appointmentId: string, userId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { doctor: true },
    });
    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }

    const isDoctor = appointment.doctor.userId === userId;
    if (!isDoctor && appointment.patientId !== userId) {
      throw new ForbiddenException('Nu aveți permisiunea de a vedea această notiță.');
    }

    const note = await this.prisma.consultationNote.findUnique({
      where: { appointmentId: appointment.id },
      ...(isDoctor ? {} : { select: PATIENT_NOTE_SELECT }),
    });
    if (!note) {
      throw new NotFoundException('Notița de consultație nu a fost găsită.');
    }
    return note;
  }

  // The appointment status stays as it is (the consultation took place)
  async deleteConsultationNote(appointmentId: string, doctorUserId: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    const note = await this.prisma.consultationNote.findUnique({ where: { appointmentId: appointment.id } });
    if (!note) {
      throw new NotFoundException('Notița de consultație nu a fost găsită.');
    }
    await this.prisma.consultationNote.delete({ where: { appointmentId: appointment.id } });
  }

  private async createVideoRoomUrl(doctorId: string, endTime: Date): Promise<string> {
    const room = await this.videoService.createRoom(`${APPOINTMENT_ROOM_PREFIX}${doctorId.slice(0, 8)}-${Date.now()}`, endTime);
    return room.roomUrl;
  }

  // action is the Romanian participle, e.g. "confirmată"
  private assertPending(status: AppointmentStatus, action: string) {
    if (status !== AppointmentStatus.PENDING) {
      throw new ConflictException(`Doar o programare în așteptare poate fi ${action}.`);
    }
  }

  private assertChangeable(appointment: { status: AppointmentStatus; startTime: Date }, action: string) {
    const active = appointment.status === AppointmentStatus.PENDING || appointment.status === AppointmentStatus.CONFIRMED;
    if (!active) {
      throw new ConflictException(`Programarea nu poate fi ${action} deoarece este ${STATUS_LABELS[appointment.status]}.`);
    }
    if (appointment.startTime.getTime() <= Date.now()) {
      throw new BadRequestException(`O programare care a început deja nu poate fi ${action}.`);
    }
  }

  private async findAppointmentForPatient(appointmentId: string, patientUserId: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }
    if (appointment.patientId !== patientUserId) {
      throw new ForbiddenException('Puteți modifica doar propriile programări.');
    }
    return appointment;
  }

  async getPatientMedicalRecord(appointmentId: string, doctorUserId: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);

    const record = await this.prisma.medicalRecord.findUnique({
      where: { patientId: appointment.patientId },
      select: {
        allergies: true,
        chronicConditions: true,
        currentMedications: true,
        updatedAt: true,
      },
    });

    return record ?? {
      allergies: [],
      chronicConditions: [],
      currentMedications: [],
      updatedAt: null,
    };
  }

  private async findAppointmentForDoctor(appointmentId: string, doctorUserId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: { doctor: true },
    });

    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }

    if (appointment.doctor.userId !== doctorUserId) {
      throw new ForbiddenException('Nu aveți permisiunea de a modifica această programare.');
    }

    return appointment;
  }
}
