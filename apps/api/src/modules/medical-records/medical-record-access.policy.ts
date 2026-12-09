import { ForbiddenException } from '@nestjs/common';
import { AppointmentStatus } from '@prisma/client';
import { UserRole } from '@medconnect/shared';

/** Statusurile de programare care dau medicului acces la dosarul pacientului (fără limită de timp). */
export const MEDICAL_RECORD_ACCESS_STATUSES: readonly AppointmentStatus[] = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
  AppointmentStatus.COMPLETED,
];

export interface MedicalRecordViewer {
  id: string;
  role: UserRole | string;
}

/**
 * Politica pură de acces. `doctorHasRelevantAppointment` e cunoscut doar pentru medici
 * (serviciul îl calculează din baza de date); pentru ceilalți nu contează.
 */
export function canViewMedicalRecord(
  viewer: MedicalRecordViewer,
  patientId: string,
  doctorHasRelevantAppointment = false,
): boolean {
  switch (viewer.role) {
    case UserRole.PATIENT:
      return viewer.id === patientId;
    case UserRole.DOCTOR:
      return doctorHasRelevantAppointment;
    default:
      return false;
  }
}

export function assertCanView(
  viewer: MedicalRecordViewer,
  patientId: string,
  doctorHasRelevantAppointment = false,
): void {
  if (!canViewMedicalRecord(viewer, patientId, doctorHasRelevantAppointment)) {
    throw new ForbiddenException('Nu aveți acces la dosarul medical al acestui pacient.');
  }
}
