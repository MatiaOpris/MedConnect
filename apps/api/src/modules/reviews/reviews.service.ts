import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateReviewInput, ReviewListQuery } from './reviews.schema';

const ALREADY_REVIEWED = 'Ați lăsat deja o recenzie pentru această programare.';

/** "Prenume N.": numele de familie nu este expus public. */
const publicName = (firstName: string, lastName: string) => {
  const initial = Array.from(lastName.trim())[0];
  return initial ? `${firstName} ${initial.toUpperCase()}.` : firstName;
};

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async createReview(patientId: string, input: CreateReviewInput) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: input.appointmentId },
      select: { patientId: true, doctorId: true, status: true },
    });
    if (!appointment) {
      throw new NotFoundException('Programarea nu a fost găsită.');
    }
    if (appointment.patientId !== patientId) {
      throw new ForbiddenException('Puteți recenza doar propriile programări.');
    }
    if (appointment.status !== AppointmentStatus.COMPLETED) {
      throw new ConflictException('Puteți lăsa o recenzie doar după finalizarea consultației.');
    }

    const existing = await this.prisma.doctorReview.findUnique({
      where: { appointmentId: input.appointmentId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(ALREADY_REVIEWED);
    }

    try {
      return await this.prisma.doctorReview.create({
        data: {
          appointmentId: input.appointmentId,
          patientId,
          doctorId: appointment.doctorId,
          rating: input.rating,
          comment: input.comment || null,
        },
        select: {
          id: true,
          appointmentId: true,
          doctorId: true,
          rating: true,
          comment: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (error) {
      // Două cereri simultane: constrângerea unică pe appointment_id respinge a doua.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(ALREADY_REVIEWED);
      }
      throw error;
    }
  }

  async getDoctorReviews(doctorId: string, { page, limit }: ReviewListQuery) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      select: { id: true },
    });
    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }

    const where: Prisma.DoctorReviewWhereInput = { doctorId };
    const [stats, reviews] = await Promise.all([
      this.prisma.doctorReview.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
      this.prisma.doctorReview.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          patient: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

    const total = stats._count._all;
    const average = stats._avg.rating;

    return {
      // Media tuturor recenziilor (nu doar a paginii), cu o zecimală; null fără recenzii.
      averageRating: average === null ? null : Math.round(average * 10) / 10,
      count: total,
      data: reviews.map(({ patient, ...review }) => ({
        ...review,
        patientName: publicName(patient.firstName, patient.lastName),
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }
}
