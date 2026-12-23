import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { DoctorApprovalStatus, Prisma } from '@prisma/client';
import { DoctorSearchInput } from '@medconnect/shared';

/** Prisma nu escapează wildcard-urile LIKE din `contains`: "%" ar potrivi orice, "_" orice caracter. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class DoctorsService {
  constructor(private prisma: PrismaService) {}

  async searchDoctors(filters: Omit<DoctorSearchInput, 'sort'> & { sort?: DoctorSearchInput['sort'] }) {
    const { query, specialtyId, city, consultationType, page = 1, limit = 10, sort = 'name_asc' } = filters;
    const skip = (page - 1) * limit;
    const direction = sort === 'name_desc' ? 'desc' : 'asc';

    const where: Prisma.DoctorProfileWhereInput = {
      // Critical Rule from Sprint 2: unapproved or suspended doctors do NOT appear in search
      approvalStatus: DoctorApprovalStatus.APPROVED,
    };

    const cityFilter = city?.trim();
    if (cityFilter) {
      where.city = { contains: escapeLike(cityFilter), mode: 'insensitive' };
    }

    const specialtyFilter = specialtyId?.trim();
    if (specialtyFilter) {
      where.specialties = {
        some: { specialtyId: specialtyFilter },
      };
    }

    if (consultationType) {
      where.consultationTypes = { some: { type: consultationType } };
    }

    // Fiecare cuvânt din căutare trebuie să se regăsească în prenume, nume sau clinică,
    // deci "Ion Popescu" găsește un medic cu prenumele Ion și numele Popescu.
    // Titlul "Dr." / "Dr" este ignorat.
    const nameTokens = (query ?? '')
      .split(/\s+/)
      .filter((token) => token.length > 0 && !/^dr\.?$/i.test(token))
      .map(escapeLike);
    if (nameTokens.length > 0) {
      where.AND = nameTokens.map((token) => ({
        OR: [
          { user: { firstName: { contains: token, mode: 'insensitive' as const } } },
          { user: { lastName: { contains: token, mode: 'insensitive' as const } } },
          { clinicName: { contains: token, mode: 'insensitive' as const } },
        ],
      }));
    }

    const [total, doctors] = await Promise.all([
      this.prisma.doctorProfile.count({ where }),
      this.prisma.doctorProfile.findMany({
        where,
        skip,
        take: limit,
        // Ordine stabilă, altfel paginarea poate repeta sau sări medici între pagini
        orderBy: [
          { user: { lastName: direction } },
          { user: { firstName: direction } },
          { id: 'asc' },
        ],
        include: {
          user: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          specialties: {
            include: { specialty: true },
          },
          consultationTypes: true,
          weeklySchedules: true,
        },
      }),
    ]);

    return {
      data: doctors,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getDoctorProfile(doctorId: string) {
    const doctor = await this.prisma.doctorProfile.findUnique({
      where: { id: doctorId },
      include: {
        user: {
          select: { id: true, firstName: true, lastName: true, email: true, phoneNumber: true },
        },
        specialties: {
          include: { specialty: true },
        },
        consultationTypes: true,
        weeklySchedules: true,
        reviews: {
          take: 5,
          orderBy: { createdAt: 'desc' },
          // Public profile: no patient id, appointment id or full name
          select: {
            id: true,
            rating: true,
            comment: true,
            createdAt: true,
            patient: { select: { firstName: true } },
          },
        },
      },
    });

    if (!doctor) {
      throw new NotFoundException('Profilul medicului nu a fost găsit.');
    }

    return doctor;
  }
}
