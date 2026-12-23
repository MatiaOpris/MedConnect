import { randomUUID } from 'node:crypto';
import { AppointmentStatus, ConsultationType, Prisma, PrismaClient, Role } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';
import { PrismaService } from '../../database/prisma.service';

/**
 * Contoarele și moderarea recenziilor pe PostgreSQL real (#55).
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1.
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

const prisma = new PrismaClient();
const serviceFor = (client: PrismaClient | Prisma.TransactionClient) =>
  new AdminService(client as unknown as PrismaService);

class Rollback extends Error {}

describeDb('Admin: contoare și recenzii (PostgreSQL)', () => {
  const runId = randomUUID().slice(0, 8);

  const seed = async (db: Prisma.TransactionClient) => {
    const mkUser = (label: string, role: Role, deletedAt: Date | null = null) =>
      db.user.create({
        data: {
          email: `${label}-${runId}@test.invalid`,
          passwordHash: 'x',
          firstName: label,
          lastName: 'Test',
          role,
          deletedAt,
        },
      });

    const specialty = await db.specialty.create({ data: { name: `Admin-${runId}` } });
    const patient = await mkUser('patient', Role.PATIENT);
    await mkUser('deleted', Role.PATIENT, new Date());
    const doctorUser = await mkUser('doctor', Role.DOCTOR);
    const doctor = await db.doctorProfile.create({
      data: { userId: doctorUser.id, clinicName: `Clinic ${runId}`, approvalStatus: 'SUSPENDED' },
    });

    const statuses = [AppointmentStatus.CONFIRMED, AppointmentStatus.CANCELLED];
    for (const [day, status] of statuses.entries()) {
      const start = new Date(Date.UTC(2032, 0, 10 + day, 9));
      await db.appointment.create({
        data: {
          patientId: patient.id,
          doctorId: doctor.id,
          specialtyId: specialty.id,
          type: ConsultationType.IN_PERSON,
          status,
          startTime: start,
          endTime: new Date(start.getTime() + 30 * 60_000),
          price: 100,
        },
      });
    }

    const review = await db.doctorReview.create({
      data: { patientId: patient.id, doctorId: doctor.id, rating: 4, comment: 'Bine' },
    });
    return { reviewId: review.id, specialtyId: specialty.id };
  };

  const removeSeed = async () => {
    // Ștergerea utilizatorilor șterge în cascadă profilul, programările și recenziile.
    await prisma.user.deleteMany({ where: { email: { endsWith: `${runId}@test.invalid` } } });
    await prisma.specialty.deleteMany({ where: { name: `Admin-${runId}` } });
  };

  afterAll(async () => {
    await removeSeed();
    await prisma.$disconnect();
  });

  it('contoarele cresc exact cu rândurile adăugate', async () => {
    // RepeatableRead: scrierile altor suite nu schimbă numărătoarea; rollback la final.
    const run = prisma.$transaction(
      async (tx) => {
        const before = await serviceFor(tx).getDashboardStats();
        await seed(tx);
        const after = await serviceFor(tx).getDashboardStats();

        expect(after.users).toEqual({
          total: before.users.total + 2,
          patients: before.users.patients + 1,
          doctors: before.users.doctors + 1,
          admins: before.users.admins,
        });
        expect(after.doctors).toEqual({ ...before.doctors, suspended: before.doctors.suspended + 1 });
        expect(after.appointments.total).toBe(before.appointments.total + 2);
        expect(after.appointments.upcoming).toBe(before.appointments.upcoming + 1);
        expect(after.appointments.byStatus.CONFIRMED).toBe(before.appointments.byStatus.CONFIRMED + 1);
        expect(after.appointments.byStatus.CANCELLED).toBe(before.appointments.byStatus.CANCELLED + 1);
        expect(after.reviews.total).toBe(before.reviews.total + 1);
        expect(after.reviews.averageRating).not.toBeNull();
        throw new Rollback();
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 20_000 },
    );

    await expect(run).rejects.toBeInstanceOf(Rollback);
  });

  it('listează și șterge o recenzie; a doua ștergere dă 404', async () => {
    const { reviewId } = await seed(prisma);
    const service = serviceFor(prisma);

    const { items } = await service.listReviews(1, 50);
    const listed = items.find((item) => item.id === reviewId);
    expect(listed).toMatchObject({ doctorName: 'doctor Test', patientName: 'patient T.', rating: 4 });
    expect(JSON.stringify(listed)).not.toContain('@');

    await expect(service.deleteReview(reviewId)).resolves.toEqual({ deleted: true });
    expect(await prisma.doctorReview.findUnique({ where: { id: reviewId } })).toBeNull();
    await expect(service.deleteReview(reviewId)).rejects.toThrow(NotFoundException);
  });
});
