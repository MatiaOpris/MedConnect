import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { PrismaService } from '../../database/prisma.service';
import { Role } from '@prisma/client';
import { UserRole } from '@medconnect/shared';

jest.mock('argon2', () => ({
  hash: jest.fn().mockResolvedValue('$argon2id$hashed'),
  verify: jest.fn(),
}));

import * as argon2 from 'argon2';

const mockUser = {
  id: 'uuid-1',
  email: 'test@example.com',
  passwordHash: '$argon2id$hashed',
  firstName: 'Ion',
  lastName: 'Popescu',
  phoneNumber: null,
  role: Role.PATIENT,
  gdprConsent: true,
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
};

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
};

const mockJwt = {
  sign: jest.fn().mockReturnValue('mock.jwt.token'),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockJwt.sign.mockReturnValue('mock.jwt.token');
    (argon2.hash as jest.Mock).mockResolvedValue('$argon2id$hashed');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: JwtService, useValue: mockJwt },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('registerPatient', () => {
    const input = {
      email: 'test@example.com',
      password: 'Parola123!',
      firstName: 'Ion',
      lastName: 'Popescu',
      gdprConsent: true,
    };

    it('creează utilizatorul cu rol PATIENT și returnează token', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(mockUser);

      const result = await service.registerPatient(input);

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: input.email,
            role: Role.PATIENT,
            gdprConsent: true,
          }),
        }),
      );
      expect(result.token).toBe('mock.jwt.token');
      expect(result.user.role).toBe(Role.PATIENT);
    });

    it('hash-uiește parola cu argon2 înainte de stocare', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(mockUser);

      await service.registerPatient(input);

      expect(argon2.hash).toHaveBeenCalledWith(input.password);
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ passwordHash: '$argon2id$hashed' }),
        }),
      );
    });

    it('creează fișa medicală goală la înregistrare', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(mockUser);

      await service.registerPatient(input);

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            medicalRecord: { create: {} },
          }),
        }),
      );
    });

    it('aruncă ConflictException dacă emailul există deja', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(service.registerPatient(input)).rejects.toThrow(ConflictException);
    });
  });

  describe('registerDoctor', () => {
    const doctorInput = {
      email: 'dr@example.com',
      password: 'Parola123!',
      firstName: 'Ana',
      lastName: 'Ionescu',
      gdprConsent: true,
      role: UserRole.DOCTOR as UserRole.DOCTOR,
      clinicName: 'Clinica Test',
      city: 'București',
      experienceYears: 5,
      consultationFee: 200,
      specialtyIds: ['specialty-uuid-1'],
    };

    it('creează utilizatorul cu rol DOCTOR', async () => {
      const doctorUser = { ...mockUser, role: Role.DOCTOR };
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(doctorUser);

      const result = await service.registerDoctor(doctorInput);

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: Role.DOCTOR }),
        }),
      );
      expect(result.user.role).toBe(Role.DOCTOR);
    });

    it('hash-uiește parola cu argon2 înainte de stocare', async () => {
      const doctorUser = { ...mockUser, role: Role.DOCTOR };
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(doctorUser);

      await service.registerDoctor(doctorInput);

      expect(argon2.hash).toHaveBeenCalledWith(doctorInput.password);
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ passwordHash: '$argon2id$hashed' }),
        }),
      );
    });

    it('creează profilul de doctor cu specialități și tipuri de consultație', async () => {
      const doctorUser = { ...mockUser, role: Role.DOCTOR };
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue(doctorUser);

      await service.registerDoctor(doctorInput);

      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            doctorProfile: {
              create: expect.objectContaining({
                clinicName: doctorInput.clinicName,
                city: doctorInput.city,
                specialties: {
                  create: [{ specialtyId: 'specialty-uuid-1' }],
                },
                consultationTypes: {
                  create: expect.arrayContaining([
                    expect.objectContaining({ type: 'IN_PERSON' }),
                    expect.objectContaining({ type: 'ONLINE' }),
                  ]),
                },
              }),
            },
          }),
        }),
      );
    });

    it('aruncă ConflictException dacă emailul există deja', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      await expect(service.registerDoctor(doctorInput)).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('returnează token la credențiale corecte', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      const result = await service.login({ email: mockUser.email, password: 'Parola123!' });

      expect(result.token).toBe('mock.jwt.token');
      expect(result.user.email).toBe(mockUser.email);
    });

    it('aruncă UnauthorizedException la parolă greșită', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      (argon2.verify as jest.Mock).mockResolvedValue(false);

      await expect(
        service.login({ email: mockUser.email, password: 'Gresita1!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('aruncă UnauthorizedException la email inexistent', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nimeni@ex.com', password: 'Parola123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('generateToken', () => {
    it('generează JWT cu sub, email și rol', () => {
      service.generateToken('uuid-1', 'test@example.com', Role.ADMIN);

      expect(mockJwt.sign).toHaveBeenCalledWith(
        { sub: 'uuid-1', email: 'test@example.com', role: Role.ADMIN },
        expect.any(Object),
      );
    });
  });
});
