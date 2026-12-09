import { ConfigService } from '@nestjs/config';
import { AppointmentNotificationsService, REMINDER_QUEUE, formatDateTime } from './appointment-notifications.service';
import { PrismaService } from '../../database/prisma.service';
import { EmailService } from './email.service';

const mockPrisma = { appointment: { findUnique: jest.fn() } };
const mockEmail = {
  sendAppointmentConfirmation: jest.fn(),
  sendAppointmentReminder: jest.fn(),
  sendDoctorAppointmentChangeNotification: jest.fn(),
};
const mockBoss = { send: jest.fn() };

// Tuesday 2026-11-17 10:00 local time (UTC+2) is 08:00 UTC
const start = new Date('2026-11-17T08:00:00Z');

const appointment = (overrides = {}) => ({
  id: 'app-1',
  status: 'CONFIRMED',
  type: 'ONLINE',
  startTime: start,
  videoRoomUrl: 'https://video.example/room',
  patient: { email: 'patient@example.com', firstName: 'Ana' },
  doctor: { user: { lastName: 'Popescu' } },
  ...overrides,
});

describe('AppointmentNotificationsService', () => {
  let service: AppointmentNotificationsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new AppointmentNotificationsService(
      new ConfigService({}),
      mockPrisma as unknown as PrismaService,
      mockEmail as unknown as EmailService,
    );
    // pg-boss itself needs a database, so the tests give the service a fake one
    (service as unknown as { boss: typeof mockBoss }).boss = mockBoss;
  });

  describe('notifyConfirmed', () => {
    it('sends the confirmation email with local date and time', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await service.notifyConfirmed('app-1');

      expect(mockEmail.sendAppointmentConfirmation).toHaveBeenCalledWith('patient@example.com', {
        patientName: 'Ana',
        doctorName: 'Dr. Popescu',
        date: '17/11/2026',
        time: '10:00',
        type: 'online',
        videoUrl: 'https://video.example/room',
      });
    });

    it('does not throw when the email provider fails, and still plans the reminders', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ startTime: new Date('2099-01-01T10:00:00Z') }));
      mockEmail.sendAppointmentConfirmation.mockRejectedValue(new Error('smtp down'));

      await expect(service.notifyConfirmed('app-1')).resolves.toBeUndefined();

      expect(mockBoss.send).toHaveBeenCalledTimes(2);
    });
  });

  describe('scheduleReminders', () => {
    it('plans a job 24h and 1h before the appointment', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await service.scheduleReminders('app-1', new Date('2026-11-10T00:00:00Z'));

      expect(mockBoss.send).toHaveBeenCalledWith(
        REMINDER_QUEUE,
        { appointmentId: 'app-1', hoursLeft: 24, startTime: start.toISOString() },
        { startAfter: new Date('2026-11-16T08:00:00Z'), singletonKey: `app-1:${start.getTime()}:24` },
      );
      expect(mockBoss.send).toHaveBeenCalledWith(
        REMINDER_QUEUE,
        { appointmentId: 'app-1', hoursLeft: 1, startTime: start.toISOString() },
        { startAfter: new Date('2026-11-17T07:00:00Z'), singletonKey: `app-1:${start.getTime()}:1` },
      );
    });

    it('skips the reminders that would already be in the past', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      // 5 hours before the appointment: the 24h reminder is too late, the 1h one is fine
      await service.scheduleReminders('app-1', new Date('2026-11-17T03:00:00Z'));

      expect(mockBoss.send).toHaveBeenCalledTimes(1);
      expect(mockBoss.send.mock.calls[0][1]).toEqual({ appointmentId: 'app-1', hoursLeft: 1, startTime: start.toISOString() });
    });

    it('does nothing when the queue is not running', async () => {
      (service as unknown as { boss?: unknown }).boss = undefined;

      await expect(service.scheduleReminders('app-1')).resolves.toBeUndefined();
      expect(mockPrisma.appointment.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('notifyDoctorChanged', () => {
    it('sends a Romanian cancellation notice with the saved reason', async () => {
      const startTime = new Date(Date.now() + 48 * 60 * 60 * 1000);
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status: 'CANCELLED', startTime, cancellationReason: 'Medic indisponibil' }));

      await service.notifyDoctorChanged('app-1');

      expect(mockEmail.sendDoctorAppointmentChangeNotification).toHaveBeenCalledWith('patient@example.com', expect.objectContaining({
        patientName: 'Ana', doctorName: 'Dr. Popescu', change: 'cancelled', reason: 'Medic indisponibil',
        type: 'online', videoUrl: 'https://video.example/room',
      }));
    });

    it('includes the old and new date for a rescheduled appointment', async () => {
      const previousStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const nextStart = new Date(previousStart.getTime() + 24 * 60 * 60 * 1000);
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status: 'CONFIRMED', startTime: nextStart }));

      await service.notifyDoctorChanged('app-1', previousStart);

      expect(mockEmail.sendDoctorAppointmentChangeNotification).toHaveBeenCalledWith('patient@example.com', expect.objectContaining({
        change: 'rescheduled', date: formatDateTime(previousStart).date, time: formatDateTime(previousStart).time,
        newDate: formatDateTime(nextStart).date, newTime: formatDateTime(nextStart).time,
      }));
    });

    it('does not send a change notice for an appointment that has already started', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ startTime: new Date(Date.now() - 60_000) }));

      await service.notifyDoctorChanged('app-1');

      expect(mockEmail.sendDoctorAppointmentChangeNotification).not.toHaveBeenCalled();
    });
  });

  describe('handleReminder', () => {
    const now = new Date('2026-11-16T08:00:00Z');

    it('sends the reminder for a confirmed appointment', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());

      await expect(service.handleReminder({ appointmentId: 'app-1', hoursLeft: 24, startTime: start.toISOString() }, now)).resolves.toBe(true);

      expect(mockEmail.sendAppointmentReminder).toHaveBeenCalledWith(
        'patient@example.com',
        expect.objectContaining({ hoursLeft: 24, time: '10:00', doctorName: 'Dr. Popescu' }),
      );
    });

    it.each(['CANCELLED', 'REJECTED', 'PENDING'])('sends nothing when the appointment is %s', async (status) => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ status }));

      await expect(service.handleReminder({ appointmentId: 'app-1', hoursLeft: 24, startTime: start.toISOString() }, now)).resolves.toBe(false);
      expect(mockEmail.sendAppointmentReminder).not.toHaveBeenCalled();
    });

    it('sends nothing when the appointment is gone or already started', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(null);
      await expect(service.handleReminder({ appointmentId: 'x', hoursLeft: 1, startTime: start.toISOString() }, now)).resolves.toBe(false);

      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      await expect(service.handleReminder({ appointmentId: 'app-1', hoursLeft: 1, startTime: start.toISOString() }, new Date('2026-11-17T09:00:00Z'))).resolves.toBe(false);
      expect(mockEmail.sendAppointmentReminder).not.toHaveBeenCalled();
    });

    it('sends nothing when the appointment was moved after the job was planned', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment({ startTime: new Date('2026-11-18T08:00:00Z') }));

      await expect(
        service.handleReminder({ appointmentId: 'app-1', hoursLeft: 24, startTime: start.toISOString() }, now),
      ).resolves.toBe(false);
      expect(mockEmail.sendAppointmentReminder).not.toHaveBeenCalled();
    });

    it('lets the error go up when the email fails, so pg-boss retries the job', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue(appointment());
      mockEmail.sendAppointmentReminder.mockRejectedValue(new Error('smtp down'));

      await expect(service.handleReminder({ appointmentId: 'app-1', hoursLeft: 24, startTime: start.toISOString() }, now)).rejects.toThrow('smtp down');
    });
  });
});

describe('formatDateTime', () => {
  it('uses summer time in July', () => {
    expect(formatDateTime(new Date('2026-07-15T05:00:00Z'))).toEqual({ date: '15/07/2026', time: '08:00' });
  });
});
