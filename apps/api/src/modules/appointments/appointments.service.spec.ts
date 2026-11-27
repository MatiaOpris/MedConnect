import { Test } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { cancelAppointmentSchema, rescheduleAppointmentSchema } from '@medconnect/shared';
import { AppointmentsService } from './appointments.service';
import { AppointmentStatus, ConsultationType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { VideoService } from '../video/video.service';
import { AppointmentNotificationsService } from '../notifications/appointment-notifications.service';

const mockPrisma = {
  appointment: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
};
const mockNotifications = { notifyConfirmed: jest.fn() };

const future = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

const appointment = (overrides = {}) => ({
  id: 'app-1',
  patientId: 'patient-1',
  doctorId: 'doc-1',
  status: 'PENDING',
  startTime: future(48),
  endTime: new Date(future(48).getTime() + 30 * 60 * 1000),
  doctor: { userId: 'doctor-user-1' },
  ...overrides,
});

describe('AppointmentsService', () => {
  let service: AppointmentsService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.appointment.update.mockImplementation(async ({ data }) => ({ id: 'app-1', ...data }));
    const module = await Test.createTestingModule({
      providers: [
        AppointmentsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: VideoService, useValue: {} },
        { provide: AppointmentNotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    service = module.get(AppointmentsService);
  });

  describe('confirm and reject (doctor)', () => {
    it('only the doctor of the appointment can confirm', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.confirmAppointment('app-1', 'someone-else')).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
    });

    it('only the doctor of the appointment can reject', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.rejectAppointment('app-1', 'someone-else')).rejects.toThrow(ForbiddenException);
    });

    it('confirms a pending appointment and notifies the patient', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      const result = await service.confirmAppointment('app-1', 'doctor-user-1');

      expect(result.status).toBe('CONFIRMED');
      expect(mockNotifications.notifyConfirmed).toHaveBeenCalledWith('app-1');
    });

    it.each(['CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED'])('cannot confirm or reject an appointment that is %s', async (status) => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status }));

      await expect(service.confirmAppointment('app-1', 'doctor-user-1')).rejects.toThrow(ConflictException);
      await expect(service.rejectAppointment('app-1', 'doctor-user-1')).rejects.toThrow(ConflictException);
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
      expect(mockNotifications.notifyConfirmed).not.toHaveBeenCalled();
    });

    it('rejects a pending appointment with the given reason', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      const result = await service.rejectAppointment('app-1', 'doctor-user-1', 'On holiday');

      expect(result).toMatchObject({ status: 'REJECTED', cancellationReason: 'On holiday' });
    });
  });

  describe('cancelAppointment (patient)', () => {
    it('throws NotFound for an unknown appointment', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(null);

      await expect(service.cancelAppointment('x', 'patient-1')).rejects.toThrow(NotFoundException);
    });

    it('a patient cannot cancel the appointment of someone else', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.cancelAppointment('app-1', 'patient-2')).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
    });

    it.each(['PENDING', 'CONFIRMED'])('cancels a %s appointment', async (status) => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status }));

      const result = await service.cancelAppointment('app-1', 'patient-1', 'Cannot come');

      expect(result).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Cannot come' });
    });

    it('uses a default reason when none is given', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      const result = await service.cancelAppointment('app-1', 'patient-1');

      expect(result.cancellationReason).toBe('Cancelled by the patient');
    });

    it.each(['REJECTED', 'CANCELLED', 'COMPLETED'])('cannot cancel an appointment that is %s', async (status) => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status }));

      await expect(service.cancelAppointment('app-1', 'patient-1')).rejects.toThrow(ConflictException);
    });

    it('cannot cancel an appointment that already started', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ startTime: future(-1) }));

      await expect(service.cancelAppointment('app-1', 'patient-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('rescheduleAppointment (patient)', () => {
    const newStart = future(72).toISOString();

    it('a patient cannot reschedule the appointment of someone else', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.rescheduleAppointment('app-1', 'patient-2', newStart)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
    });

    it('rejects a new time in the past', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.rescheduleAppointment('app-1', 'patient-1', future(-5).toISOString())).rejects.toThrow(BadRequestException);
    });

    it('rejects a new time that overlaps another appointment of the doctor', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      mockPrisma.appointment.findFirst.mockResolvedValue({ id: 'other' });

      await expect(service.rescheduleAppointment('app-1', 'patient-1', newStart)).rejects.toThrow(ConflictException);
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
    });

    it('ignores the appointment itself and the inactive ones in the overlap check', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      mockPrisma.appointment.findFirst.mockResolvedValue(null);

      await service.rescheduleAppointment('app-1', 'patient-1', newStart);

      const where = mockPrisma.appointment.findFirst.mock.calls[0][0].where;
      expect(where.id).toEqual({ not: 'app-1' });
      expect(where.doctorId).toBe('doc-1');
      expect(where.status.notIn).toEqual(expect.arrayContaining(['CANCELLED', 'REJECTED']));
    });

    it('moves the appointment, keeps its length and sets it back to PENDING', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status: 'CONFIRMED' }));
      mockPrisma.appointment.findFirst.mockResolvedValue(null);

      const result = await service.rescheduleAppointment('app-1', 'patient-1', newStart);

      expect(result.status).toBe('PENDING');
      expect(result.startTime).toEqual(new Date(newStart));
      expect(result.endTime.getTime() - result.startTime.getTime()).toBe(30 * 60 * 1000);
    });

    it('turns the database exclusion constraint error into a 409', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      mockPrisma.appointment.findFirst.mockResolvedValue(null);
      mockPrisma.appointment.update.mockRejectedValue(new Error('conflicting key value violates exclusion constraint "no_overlapping_appointments"'));

      await expect(service.rescheduleAppointment('app-1', 'patient-1', newStart)).rejects.toThrow(ConflictException);
    });

    it('lets other database errors go up', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      mockPrisma.appointment.findFirst.mockResolvedValue(null);
      mockPrisma.appointment.update.mockRejectedValue(new Error('connection lost'));

      await expect(service.rescheduleAppointment('app-1', 'patient-1', newStart)).rejects.toThrow('connection lost');
    });
  });
});

describe('cancel and reschedule schemas', () => {
  it('cancel accepts an empty body and a reason, but not a very long one', () => {
    expect(cancelAppointmentSchema.safeParse({}).success).toBe(true);
    expect(cancelAppointmentSchema.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
  });

  it('reschedule needs an ISO start time', () => {
    expect(rescheduleAppointmentSchema.safeParse({ startTime: '2099-01-01T10:00:00.000Z' }).success).toBe(true);
    expect(rescheduleAppointmentSchema.safeParse({ startTime: 'tomorrow' }).success).toBe(false);
    expect(rescheduleAppointmentSchema.safeParse({}).success).toBe(false);
  });
});

describe('Patient appointment history', () => {
  it('scopes the query to the patient and selects only the patient-facing part of consultation notes', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = { appointment: { findMany } } as unknown as PrismaService;
    const service = new AppointmentsService(prisma, {} as VideoService, {} as AppointmentNotificationsService);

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
    {} as AppointmentNotificationsService,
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

  it.each([-10 * 60 * 1000 - 1, 20 * 60 * 1000])('rejects entry outside the appointment window (%sms)', async (offset) => {
    jest.spyOn(Date, 'now').mockReturnValue(startTime.getTime() + offset);
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });

  it.each([{ status: AppointmentStatus.PENDING }, { status: AppointmentStatus.CANCELLED }, { type: ConsultationType.IN_PERSON }])('rejects an ineligible appointment %j', async (change) => {
    findFirst.mockResolvedValue({ ...appointment, ...change });
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });

  it('allows entry exactly 10 minutes before the start but not 11', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(startTime.getTime() - 11 * 60_000);
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();

    jest.spyOn(Date, 'now').mockReturnValue(startTime.getTime() - 10 * 60_000);
    await service.joinVideoAppointment('appointment', 'patient');
    expect(createJoinToken).toHaveBeenCalledWith('medconnect-appointment', 'Ana Pop', endTime);
  });

  it('allows a completed appointment inside the window', async () => {
    findFirst.mockResolvedValue({ ...appointment, status: AppointmentStatus.COMPLETED });
    await service.joinVideoAppointment('appointment', 'doctor');
    expect(createJoinToken).toHaveBeenCalledWith('medconnect-appointment', 'Mara Ionescu', endTime);
  });

  it('rejects a completed appointment after the end', async () => {
    findFirst.mockResolvedValue({ ...appointment, status: AppointmentStatus.COMPLETED });
    jest.spyOn(Date, 'now').mockReturnValue(endTime.getTime());
    await expect(service.joinVideoAppointment('appointment', 'doctor')).rejects.toThrow(ForbiddenException);
  });

  it.each([null, 'https://medconnect.daily.co/other-room', 'not a url'])('reports a missing room for %s', async (videoRoomUrl) => {
    findFirst.mockResolvedValue({ ...appointment, videoRoomUrl });
    await expect(service.joinVideoAppointment('appointment', 'patient')).rejects.toThrow(NotFoundException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });
});
