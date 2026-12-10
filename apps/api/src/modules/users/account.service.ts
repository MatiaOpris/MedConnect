import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { AppointmentStatus, Role } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { hashPassword } from '../auth/auth.password';

export const ACCOUNT_DELETION_CANCELLATION_REASON = 'Cont șters de pacient';
export const STAFF_DELETION_FORBIDDEN_MESSAGE =
  'Contul de medic/administrator se șterge prin administrator.';
export const WRONG_PASSWORD_MESSAGE = 'Parola este incorectă.';
export const USER_NOT_FOUND_MESSAGE = 'Utilizatorul nu a fost găsit.';
export const ACCOUNT_DELETED_MESSAGE =
  'Contul a fost șters. Datele personale au fost eliminate, iar istoricul consultațiilor a fost anonimizat.';

/** Domeniu rezervat (RFC 2606): adresa anonimizată nu poate primi email și nu se poate reînregistra. */
export function anonymizedEmail(userId: string): string {
  return `deleted-${userId}@deleted.medconnect.invalid`;
}

/** Numele fișierului de export: `medconnect-export-AAAA-LL-ZZ.json`. */
export function exportFileName(date: Date): string {
  return `medconnect-export-${date.toISOString().slice(0, 10)}.json`;
}

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Toate datele personale ale utilizatorului, în JSON (dreptul la portabilitate).
   * Notițele clinice interne ale medicului (`clinicalNotes`) nu fac parte din export, iar
   * pentru medici nu se includ datele pacienților lor.
   */
  async exportData(userId: string, now: Date = new Date()) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        role: true,
        gdprConsent: true,
        gdprConsentAt: true,
        createdAt: true,
        updatedAt: true,
        medicalRecord: {
          select: {
            allergies: true,
            chronicConditions: true,
            currentMedications: true,
            updatedAt: true,
          },
        },
        doctorProfile: {
          select: {
            clinicName: true,
            city: true,
            experienceYears: true,
            consultationFee: true,
            approvalStatus: true,
            bio: true,
            createdAt: true,
            updatedAt: true,
            specialties: { select: { specialty: { select: { name: true } } } },
            consultationTypes: { select: { type: true, durationMinutes: true, price: true } },
            weeklySchedules: {
              select: { dayOfWeek: true, startTime: true, endTime: true, isBreak: true },
            },
          },
        },
        appointments: {
          orderBy: { startTime: 'asc' },
          select: {
            id: true,
            type: true,
            status: true,
            startTime: true,
            endTime: true,
            price: true,
            cancellationReason: true,
            createdAt: true,
            specialty: { select: { name: true } },
            doctor: {
              select: {
                clinicName: true,
                city: true,
                user: { select: { firstName: true, lastName: true } },
              },
            },
            consultationNote: {
              select: {
                diagnosis: true,
                recommendations: true,
                aiSummary: true,
                createdAt: true,
                updatedAt: true,
              },
            },
          },
        },
        reviews: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            doctor: { select: { user: { select: { firstName: true, lastName: true } } } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(USER_NOT_FOUND_MESSAGE);
    }

    const { medicalRecord, doctorProfile, appointments, reviews, gdprConsent, gdprConsentAt, ...account } =
      user;

    const doctorName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;

    return {
      exportedAt: now.toISOString(),
      account,
      consent: { gdprConsent, gdprConsentAt },
      medicalRecord,
      appointments: appointments.map((a) => ({
        id: a.id,
        doctor: {
          name: doctorName(a.doctor.user),
          clinicName: a.doctor.clinicName,
          city: a.doctor.city,
        },
        specialty: a.specialty.name,
        type: a.type,
        status: a.status,
        startTime: a.startTime,
        endTime: a.endTime,
        price: a.price.toString(),
        cancellationReason: a.cancellationReason,
        createdAt: a.createdAt,
        consultationNote: a.consultationNote,
      })),
      reviews: reviews.map((r) => ({
        id: r.id,
        doctor: doctorName(r.doctor.user),
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
      ...(user.role === Role.DOCTOR && doctorProfile
        ? {
            doctorProfile: {
              ...doctorProfile,
              consultationFee: doctorProfile.consultationFee.toString(),
              specialties: doctorProfile.specialties.map((s) => s.specialty.name),
              consultationTypes: doctorProfile.consultationTypes.map((c) => ({
                ...c,
                price: c.price.toString(),
              })),
            },
          }
        : {}),
    };
  }

  /**
   * Ștergerea contului de pacient (dreptul de a fi uitat), cu păstrarea integrității medicale:
   * programările trecute și notițele lor rămân, legate de un utilizator anonimizat; dosarul
   * medical și recenziile se șterg; programările viitoare încă active se anulează.
   */
  async deleteAccount(userId: string, password: string, now: Date = new Date()) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true, passwordHash: true, deletedAt: true },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException(USER_NOT_FOUND_MESSAGE);
    }
    if (user.role !== Role.PATIENT) {
      throw new ForbiddenException(STAFF_DELETION_FORBIDDEN_MESSAGE);
    }
    if (!(await this.verifyPassword(user.passwordHash, password, user.id))) {
      throw new UnauthorizedException(WRONG_PASSWORD_MESSAGE);
    }

    // Parola nouă nu e cunoscută nimănui: contul nu mai poate fi folosit nici teoretic.
    const unusablePasswordHash = await hashPassword(randomBytes(32).toString('base64url'));

    const cancelled = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({
        where: {
          patientId: userId,
          status: { in: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] },
          startTime: { gt: now },
        },
        data: {
          status: AppointmentStatus.CANCELLED,
          cancellationReason: ACCOUNT_DELETION_CANCELLATION_REASON,
        },
      });
      await tx.medicalRecord.deleteMany({ where: { patientId: userId } });
      await tx.doctorReview.deleteMany({ where: { patientId: userId } });
      await tx.user.update({
        where: { id: userId },
        data: {
          email: anonymizedEmail(userId),
          firstName: 'Utilizator',
          lastName: 'șters',
          phoneNumber: null,
          passwordHash: unusablePasswordHash,
          gdprConsent: false,
          deletedAt: now,
        },
      });
      return count;
    });

    return { message: ACCOUNT_DELETED_MESSAGE, cancelledAppointments: cancelled };
  }

  private async verifyPassword(hash: string, password: string, userId: string): Promise<boolean> {
    try {
      return (await argon2.verify(hash, password)) === true;
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      this.logger.error(`argon2.verify a eșuat pentru utilizatorul ${userId}: ${reason}`);
      return false;
    }
  }
}
