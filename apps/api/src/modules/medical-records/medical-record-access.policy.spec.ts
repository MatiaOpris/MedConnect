import { AppointmentStatus } from '@prisma/client';
import { UserRole } from '@medconnect/shared';
import {
  MEDICAL_RECORD_ACCESS_STATUSES,
  assertCanView,
  canViewMedicalRecord,
} from './medical-record-access.policy';

describe('canViewMedicalRecord', () => {
  it.each([
    [UserRole.PATIENT, 'p1', 'p1', false, true],
    [UserRole.PATIENT, 'p1', 'p2', false, false],
    [UserRole.PATIENT, 'p1', 'p2', true, false],
    [UserRole.DOCTOR, 'd1', 'p1', true, true],
    [UserRole.DOCTOR, 'd1', 'p1', false, false],
    [UserRole.ADMIN, 'a1', 'p1', false, false],
    [UserRole.ADMIN, 'a1', 'p1', true, false],
    [UserRole.ADMIN, 'p1', 'p1', false, false],
  ])('%s (%s) pe pacientul %s, programare=%s -> %s', (role, id, patientId, appt, expected) => {
    expect(canViewMedicalRecord({ id, role }, patientId, appt)).toBe(expected);
  });

  it('assertCanView aruncă 403 când accesul e refuzat', () => {
    expect(() => assertCanView({ id: 'a1', role: UserRole.ADMIN }, 'p1')).toThrow('Nu aveți acces');
    expect(() => assertCanView({ id: 'p1', role: UserRole.PATIENT }, 'p1')).not.toThrow();
  });

  it('statusurile cu acces sunt PENDING, CONFIRMED, COMPLETED', () => {
    expect([...MEDICAL_RECORD_ACCESS_STATUSES].sort()).toEqual(
      [AppointmentStatus.COMPLETED, AppointmentStatus.CONFIRMED, AppointmentStatus.PENDING].sort(),
    );
  });
});
