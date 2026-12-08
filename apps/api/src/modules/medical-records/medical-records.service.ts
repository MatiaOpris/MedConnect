import { Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { UserRole } from '@medconnect/shared';
import type { MedicalRecordInput, MedicalRecordView } from '@medconnect/shared';
import { PrismaService } from '../../database/prisma.service';
import {
  MEDICAL_RECORD_ACCESS_STATUSES,
  MedicalRecordViewer,
  assertCanView,
} from './medical-record-access.policy';

const PATIENT_NAME_SELECT = { firstName: true, lastName: true } as const;

type RecordRow = {
  patientId: string;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  updatedAt: Date;
  patient: { firstName: string; lastName: string };
};

@Injectable()
export class MedicalRecordsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Citește dosarul după regulile de acces; nu scrie niciodată în baza de date. */
  async getForViewer(viewer: MedicalRecordViewer, patientId: string): Promise<MedicalRecordView> {
    assertCanView(viewer, patientId, await this.doctorHasRelevantAppointment(viewer, patientId));

    const patient = await this.prisma.user.findUnique({
      where: { id: patientId },
      select: { id: true, role: true, ...PATIENT_NAME_SELECT, medicalRecord: true },
    });
    if (!patient || patient.role !== Role.PATIENT) {
      throw new NotFoundException('Pacientul nu a fost găsit.');
    }

    const record = patient.medicalRecord;
    return {
      patientId: patient.id,
      patient: { firstName: patient.firstName, lastName: patient.lastName },
      allergies: record?.allergies ?? [],
      chronicConditions: record?.chronicConditions ?? [],
      currentMedications: record?.currentMedications ?? [],
      updatedAt: record ? record.updatedAt.toISOString() : null,
    };
  }

  async updateOwn(patientId: string, input: MedicalRecordInput): Promise<MedicalRecordView> {
    const row: RecordRow = await this.prisma.medicalRecord.upsert({
      where: { patientId },
      update: input,
      create: { patientId, ...input },
      include: { patient: { select: PATIENT_NAME_SELECT } },
    });
    return {
      patientId: row.patientId,
      patient: { firstName: row.patient.firstName, lastName: row.patient.lastName },
      allergies: row.allergies,
      chronicConditions: row.chronicConditions,
      currentMedications: row.currentMedications,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async doctorHasRelevantAppointment(viewer: MedicalRecordViewer, patientId: string): Promise<boolean> {
    if (viewer.role !== UserRole.DOCTOR) return false;
    const profile = await this.prisma.doctorProfile.findUnique({
      where: { userId: viewer.id },
      select: { id: true },
    });
    if (!profile) return false;
    const appointment = await this.prisma.appointment.findFirst({
      where: { doctorId: profile.id, patientId, status: { in: [...MEDICAL_RECORD_ACCESS_STATUSES] } },
      select: { id: true },
    });
    return appointment !== null;
  }
}
