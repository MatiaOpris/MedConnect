import type { PrismaService } from '../../database/prisma.service';
import type { VideoService } from '../video/video.service';
import { AppointmentsService } from './appointments.service';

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
