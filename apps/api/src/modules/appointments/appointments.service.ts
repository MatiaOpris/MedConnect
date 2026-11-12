import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentStatus, ConsultationType, DoctorApprovalStatus } from '@prisma/client';
import { APPOINTMENT_ROOM_PREFIX, CreateAppointmentInput, ConsultationNoteInput, getAppointmentVideoRoomName } from '@medconnect/shared';
import { VideoService } from '../video/video.service';

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private videoService: VideoService,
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
      const room = await this.videoService.createRoom(`${APPOINTMENT_ROOM_PREFIX}${doctor.id.slice(0, 8)}-${Date.now()}`, endTime);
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
    return this.prisma.appointment.update({
      where: { id: appointment.id },
      data: { status: AppointmentStatus.CONFIRMED },
    });
  }

  async rejectAppointment(appointmentId: string, doctorUserId: string, reason?: string) {
    const appointment = await this.findAppointmentForDoctor(appointmentId, doctorUserId);
    return this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: AppointmentStatus.REJECTED,
        cancellationReason: reason || 'Refuzat de medic',
      },
    });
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
    if (appointment.type !== ConsultationType.ONLINE || appointment.status !== AppointmentStatus.CONFIRMED ||
        now < appointment.startTime.getTime() || now >= appointment.endTime.getTime()) {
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
