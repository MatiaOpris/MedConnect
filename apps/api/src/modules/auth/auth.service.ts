import { Injectable, Logger, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../database/prisma.service';
import * as argon2 from 'argon2';
import { Prisma, Role, DoctorApprovalStatus, ConsultationType } from '@prisma/client';
import { getAuthTokenTtlSeconds } from './auth.cookie';
import { DUMMY_PASSWORD_HASH, hashPassword } from './auth.password';
import { RegisterPatientInput, RegisterDoctorInput, LoginInput } from '@medconnect/shared';

const INVALID_CREDENTIALS_MESSAGE = 'Email sau parolă incorectă.';

const EMAIL_TAKEN_MESSAGE = 'O adresă de email identică este deja înregistrată.';

/**
 * P2002 pe coloana `email`: o cerere concurentă a creat contul între verificarea
 * `findUnique` și `create`. Alte încălcări de unicitate nu sunt despre email.
 */
function isEmailUniqueViolation(e: unknown): boolean {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') {
    return false;
  }
  const target = e.meta?.target;
  if (Array.isArray(target)) return target.includes('email');
  return typeof target === 'string' && target.includes('email');
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async registerPatient(data: RegisterPatientInput) {
    const existing = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      throw new ConflictException(EMAIL_TAKEN_MESSAGE);
    }

    const passwordHash = await hashPassword(data.password);

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email: data.email,
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          phoneNumber: data.phoneNumber,
          role: Role.PATIENT,
          gdprConsent: data.gdprConsent,
          gdprConsentAt: data.gdprConsent ? new Date() : null,
          medicalRecord: {
            create: {},
          },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          role: true,
          gdprConsent: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (e) {
      if (isEmailUniqueViolation(e)) {
        throw new ConflictException(EMAIL_TAKEN_MESSAGE);
      }
      throw e;
    }

    const token = this.generateToken(user.id, user.email, user.role);
    return { user, token };
  }

  async registerDoctor(data: RegisterDoctorInput) {
    const existing = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      throw new ConflictException(EMAIL_TAKEN_MESSAGE);
    }

    const passwordHash = await hashPassword(data.password);

    // Un ID trimis de două ori ar încălca cheia unică (doctor, specialitate).
    const specialtyIds = [...new Set(data.specialtyIds)];

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email: data.email,
          passwordHash,
          firstName: data.firstName,
          lastName: data.lastName,
          phoneNumber: data.phoneNumber,
          role: Role.DOCTOR,
          gdprConsent: data.gdprConsent,
          gdprConsentAt: data.gdprConsent ? new Date() : null,
          doctorProfile: {
            create: {
              clinicName: data.clinicName,
              city: data.city,
              experienceYears: data.experienceYears,
              consultationFee: data.consultationFee,
              approvalStatus: DoctorApprovalStatus.PENDING,
              specialties: {
                create: specialtyIds.map((id) => ({ specialtyId: id })),
              },
              consultationTypes: {
                create: [
                  { type: ConsultationType.IN_PERSON, durationMinutes: 30, price: data.consultationFee },
                  { type: ConsultationType.ONLINE, durationMinutes: 20, price: Math.round(data.consultationFee * 0.8) },
                ],
              },
            },
          },
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phoneNumber: true,
          role: true,
          gdprConsent: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    } catch (e) {
      if (isEmailUniqueViolation(e)) {
        throw new ConflictException(EMAIL_TAKEN_MESSAGE);
      }
      throw e;
    }

    const token = this.generateToken(user.id, user.email, user.role);
    return { user, token };
  }

  async login(data: LoginInput) {
    const user = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    // Emailul inexistent trece tot prin argon2 (hash dummy), ca timpul să nu-l dezvăluie.
    const isMatch = await this.verifyPassword(
      user?.passwordHash ?? DUMMY_PASSWORD_HASH,
      data.password,
      user?.id,
    );
    if (!user || !isMatch) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }

    const safeUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      role: user.role,
      gdprConsent: user.gdprConsent,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };

    const token = this.generateToken(user.id, user.email, user.role);
    return { user: safeUser, token };
  }

  /**
   * Un hash stricat în baza de date (sau o eroare argon2) nu devine 500: clientul primește
   * același 401, iar eroarea se loghează (fără email) ca să poată fi reparată.
   */
  private async verifyPassword(hash: string, password: string, userId?: string): Promise<boolean> {
    try {
      return (await argon2.verify(hash, password)) === true;
    } catch (e) {
      const subject = userId ? `utilizatorul ${userId}` : 'hash-ul dummy';
      const reason = e instanceof Error ? e.message : String(e);
      this.logger.error(`argon2.verify a eșuat pentru ${subject}: ${reason}`);
      return false;
    }
  }

  generateToken(userId: string, email: string, role: string): string {
    return this.jwtService.sign(
      { sub: userId, email, role },
      { expiresIn: getAuthTokenTtlSeconds() },
    );
  }
}
