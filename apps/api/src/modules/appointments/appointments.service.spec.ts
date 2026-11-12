import type { PrismaService } from '../../database/prisma.service';
import type { VideoService } from '../video/video.service';
import { AppointmentsService } from './appointments.service';
import { AppointmentStatus, ConsultationType } from '@prisma/client';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('Patient appointment history', () => {
  it('scopes the query to the patient and selects only the patient-facing part of consultation notes', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { appointment: { findMany } } as unknown as PrismaService;
    const service = new AppointmentsService(prisma, {} as VideoService);

    await service.getPatientAppointments('patient-1');

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { patientId: 'patient-1' },
      include: expect.objectContaining({ consultationNote: { select: { recommendations: true } } }),
    }));
  });
});

describe('Appointment video entry', () => {
  const startTime = new Date('2026-11-18T08:00:00Z');
  const endTime = new Date('2026-11-18T08:20:00Z');
  const appointment = {
    patientId: 'patient', patient: { firstName: 'Ana', lastName: 'Pop' },
    doctor: { user: { firstName: 'Mara', lastName: 'Ionescu' } },
    status: AppointmentStatus.CONFIRMED, type: ConsultationType.ONLINE, startTime, endTime,
    videoRoomUrl: 'https://medconnect.daily.co/medconnect-appointment',
  };
  const findFirst = jest.fn();
  const createJoinToken = jest.fn();
  const service = new AppointmentsService(
    { appointment: { findFirst } } as unknown as PrismaService,
    { createJoinToken } as unknown as VideoService,
  );

  beforeEach(() => {
    findFirst.mockReset().mockResolvedValue(appointment);
    createJoinToken.mockReset();
    jest.spyOn(Date, 'now').mockReturnValue(startTime.getTime());
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([['patient', 'Ana Pop'], ['doctor', 'Mara Ionescu']])('allows the assigned %s', async (id, name) => {
    await service.joinVideoAppointment('appointment', id);
    expect(findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'appointment', OR: [{ patientId: id }, { doctor: { userId: id } }] },
    }));
    expect(createJoinToken).toHaveBeenCalledWith('medconnect-appointment', name, endTime);
  });

  it('does not issue a token for someone outside the appointment', async () => {
    findFirst.mockResolvedValue(null);
    await expect(service.joinVideoAppointment('appointment', 'stranger')).rejects.toThrow(NotFoundException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });

  it.each([-1, 20 * 60 * 1000])('rejects entry outside the appointment window (%sms)', async (offset) => {
    jest.spyOn(Date, 'now').mockReturnValue(startTime.getTime() + offset);
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });

  it.each([{ status: AppointmentStatus.PENDING }, { type: ConsultationType.IN_PERSON }])('rejects an ineligible appointment %j', async (change) => {
    findFirst.mockResolvedValue({ ...appointment, ...change });
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });
});
