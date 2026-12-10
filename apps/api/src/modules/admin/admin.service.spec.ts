import { AdminService } from './admin.service';
import { PrismaService } from '../../database/prisma.service';

describe('AdminService', () => {
  const prisma = {
    doctorProfile: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), count: jest.fn() },
    user: { count: jest.fn() }, appointment: { count: jest.fn() },
  };
  const service = new AdminService(prisma as unknown as PrismaService);
  beforeEach(() => jest.resetAllMocks());

  it('lists all approval states without selecting password data', async () => {
    prisma.doctorProfile.findMany.mockResolvedValue([]);
    await service.getDoctors();
    const args = prisma.doctorProfile.findMany.mock.calls[0][0];
    expect(args).not.toHaveProperty('where');
    expect(args.include.user.select.email).toBe(true);
    expect(args.include.user.select).not.toHaveProperty('passwordHash');
    expect(args.include.specialties).toBeDefined();
  });

  it('updates status and omits passwords from the response query', async () => {
    prisma.doctorProfile.findUnique.mockResolvedValue({ id: 'doctor' });
    await service.updateDoctorStatus('doctor', 'SUSPENDED');
    expect(prisma.doctorProfile.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'doctor' }, data: { approvalStatus: 'SUSPENDED' } }));
    expect(prisma.doctorProfile.update.mock.calls[0][0].include.user.select).not.toHaveProperty('passwordHash');
  });

  it('rejects updates for a missing doctor', async () => {
    prisma.doctorProfile.findUnique.mockResolvedValue(null);
    await expect(service.updateDoctorStatus('missing', 'APPROVED')).rejects.toMatchObject({ status: 404 });
    expect(prisma.doctorProfile.update).not.toHaveBeenCalled();
  });

  it('counts pending doctors separately from suspended doctors', async () => {
    prisma.doctorProfile.count.mockResolvedValueOnce(5).mockResolvedValueOnce(2).mockResolvedValueOnce(1);
    expect(await service.getDashboardStats()).toMatchObject({ totalDoctors: 5, approvedDoctors: 2, pendingDoctors: 1 });
    expect(prisma.doctorProfile.count).toHaveBeenLastCalledWith({ where: { approvalStatus: 'PENDING' } });
  });
});
