import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, ConsultationType, DoctorApprovalStatus } from '@prisma/client';
import { CreateAppointmentInput, ConsultationNoteInput } from '@medconnect/shared';
import { VideoService } from '../video/video.service';
import { AppointmentNotificationsService } from '../notifications/appointment-notifications.service';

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
      include: { consultationTypes: true },
    });

    if (!doctor || doctor.approvalStatus !== DoctorApprovalStatus.APPROVED) {
      throw new BadRequestException('Medicul selectat nu este disponibil sau aprobat.');
    }

    const typeConfig = doctor.consultationTypes.find((t) => t.type === data.type);
    const durationMinutes = typeConfig ? typeConfig.durationMinutes : 30;
    const price = typeConfig ? typeConfig.price : doctor.consultationFee;

    const startTime = new Date(data.startTime);
    const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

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
      throw new ConflictException('Intervalul orar selectat se suprapune cu o altă programare existentă a medicului.');
    }

    let videoRoomUrl: string | undefined = undefined;
    if (data.type === ConsultationType.ONLINE) {
      // Room name based on doctor and patient
      const room = await this.videoService.createRoom(`medconnect-${doctor.id.slice(0, 8)}-${Date.now()}`);
      videoRoomUrl = room.roomUrl;
    }

    // Atomic insert wrapped in a transaction - Postgres GiST exclusion constraint guarantees no race conditions
    return this.prisma.$transaction(async (tx) => {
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
  }

  async confirmAppointment(appointmentId: string, doctorUserId: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertPending(appointment.status, 'confirmed');
    const confirmed = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.CONFIRMED },
    });
    // Confirmation email and reminders, this never throws
    await this.notifications.notifyConfirmed(confirmed.id);
    return confirmed;
  }

  async cancelAppointment(appointmentId: string, patientUserId: string, reason?: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }

    if (appointment.patientId !== patientUserId) {
      throw new ForbiddenException('Nu aveți permisiunea de a anula această programare.');
    }

    return this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        status: AppointmentStatus.CANCELLED,
        cancellationReason: reason || 'Anulat de pacient',
      },
    });
  }

  async rescheduleAppointment(appointmentId: string, patientUserId: string, newStartTime: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
    });

    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }

    if (appointment.patientId !== patientUserId) {
      throw new ForbiddenException('Nu aveți permisiunea de a reprograma această programare.');
    }

    const startTime = new Date(newStartTime);
    const durationMinutes = (new Date(appointment.endTime).getTime() - new Date(appointment.startTime).getTime()) / (60 * 1000);
    const endTime = new Date(startTime.getTime() + durationMinutes * 60 * 1000);

    const overlapping = await this.prisma.appointment.findFirst({
      where: {
        doctorId: appointment.doctorId,
        id: { not: appointment.id },
        status: { notIn: [AppointmentStatus.CANCELLED, AppointmentStatus.REJECTED] },
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });

    if (overlapping) {
      throw new ConflictException('Intervalul orar selectat este deja ocupat.');
    }

    return this.prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        startTime,
        endTime,
        status: AppointmentStatus.PENDING,
      },
    });
  }

  async rejectAppointment(appointmentId: string, doctorUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    this.assertPending(appointment.status, 'rejected');
    return this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.REJECTED,
        cancellationReason: reason || 'Refuzat de medic',
      },
    });
  }

  // The patient cancels their own appointment (pending or confirmed, and not started yet).
  // The status check in the reminder job means no more reminders are sent after this.
  async cancelAppointment(appointmentId: string, patientUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForPatient(appointmentId, patientUserId);
    this.assertChangeable(appointment, 'cancelled');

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
    this.assertChangeable(appointment, 'rescheduled');

    const startTime = new Date(newStart);
    if (startTime.getTime() <= Date.now()) {
      throw new BadRequestException('The new time must be in the future.');
    }
    const endTime = new Date(startTime.getTime() + (appointment.endTime.getTime() - appointment.startTime.getTime()));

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
      throw new ConflictException('The selected time overlaps with another appointment of the doctor.');
    }

    try {
      return await this.prisma.appointment.update({
        where: { id: appointment.id },
        data: { startTime, endTime, status: AppointmentStatus.PENDING },
      });
    } catch (error) {
      // Two requests for the same time at once: the exclusion constraint in the database stops the second one
      const message = error instanceof Error ? error.message : '';
      if (message.includes('no_overlapping_appointments') || message.includes('23P01')) {
        throw new ConflictException('The selected time overlaps with another appointment of the doctor.');
      }
      throw error;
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
          },
        },
        specialty: true,
        consultationNote: { select: { recommendations: true } },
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

  async addConsultationNote(
    appointmentId: string,
    doctorUserId: string,
    data: ConsultationNoteInput,
  ) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);

    return this.prisma.consultationNote.upsert({
      where: { appointmentId: appointment.id },
      update: {
        diagnosis: data.diagnosis,
        clinicalNotes: data.clinicalNotes,
        recommendations: data.recommendations,
      },
      create: {
        appointmentId: appointment.id,
        diagnosis: data.diagnosis,
        clinicalNotes: data.clinicalNotes,
        recommendations: data.recommendations,
      },
    });
  }

  private assertPending(status: AppointmentStatus, action: string) {
    if (status !== AppointmentStatus.PENDING) {
      throw new ConflictException(`Only a pending appointment can be ${action}.`);
    }
  }

  private assertChangeable(appointment: { status: AppointmentStatus; startTime: Date }, action: string) {
    const active = appointment.status === AppointmentStatus.PENDING || appointment.status === AppointmentStatus.CONFIRMED;
    if (!active) {
      throw new ConflictException(`This appointment cannot be ${action} because it is ${appointment.status.toLowerCase()}.`);
    }
    if (appointment.startTime.getTime() <= Date.now()) {
      throw new BadRequestException(`An appointment that already started cannot be ${action}.`);
    }
  }

  private async findAppointmentForPatient(appointmentId: string, patientUserId: string) {
    const appointment = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appointment) {
      throw new NotFoundException('Appointment not found.');
    }
    if (appointment.patientId !== patientUserId) {
      throw new ForbiddenException('You can only change your own appointments.');
    }
    return appointment;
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
