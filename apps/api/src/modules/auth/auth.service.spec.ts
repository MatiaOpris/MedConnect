import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { DUMMY_PASSWORD_HASH, PASSWORD_HASH_OPTIONS } from './auth.password';
import { PrismaService } from '../../database/prisma.service';
import { Prisma, Role } from '@prisma/client';
import { UserRole } from '@medconnect/shared';

jest.mock('argon2', () => ({
  argon2id: 2,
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

const EMAIL_TAKEN = 'O adresă de email identică este deja înregistrată.';

const uniqueViolation = (target: unknown) =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: 'test',
    meta: target === undefined ? undefined : { target },
  });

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

      expect(argon2.hash).toHaveBeenCalledWith(input.password, PASSWORD_HASH_OPTIONS);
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

    it.each([
      ['listă de câmpuri', ['email']],
      ['numele constrângerii', 'users_email_key'],
    ])('mapează P2002 pe email (%s) la ConflictException', async (_label, target) => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockRejectedValue(uniqueViolation(target));

      const err = await service.registerPatient(input).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe(EMAIL_TAKEN);
    });

    it('nu atribuie emailului un P2002 fără țintă cunoscută', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      const e = uniqueViolation(undefined);
      mockPrisma.user.create.mockRejectedValue(e);

      await expect(service.registerPatient(input)).rejects.toBe(e);
    });

    it('propagă erorile neașteptate din create', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockRejectedValue(new Error('db down'));

      await expect(service.registerPatient(input)).rejects.toThrow('db down');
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

      expect(argon2.hash).toHaveBeenCalledWith(doctorInput.password, PASSWORD_HASH_OPTIONS);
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

    it('mapează P2002 pe email (cerere concurentă) la ConflictException', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockRejectedValue(uniqueViolation(['email']));

      const err = await service.registerDoctor(doctorInput).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictException);
      expect(err.message).toBe(EMAIL_TAKEN);
    });

    it('nu raportează ca email duplicat un P2002 pe altă constrângere', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      const e = uniqueViolation(['doctor_id', 'specialty_id']);
      mockPrisma.user.create.mockRejectedValue(e);

      await expect(service.registerDoctor(doctorInput)).rejects.toBe(e);
    });

    it('elimină specialitățile duplicate înainte de creare', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({ ...mockUser, role: Role.DOCTOR });

      await service.registerDoctor({
        ...doctorInput,
        specialtyIds: ['s-1', 's-2', 's-1'],
      });

      const created = mockPrisma.user.create.mock.calls[0][0].data.doctorProfile.create;
      expect(created.specialties.create).toEqual([{ specialtyId: 's-1' }, { specialtyId: 's-2' }]);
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

    it('la email inexistent rulează argon2.verify pe hash-ul dummy', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      (argon2.verify as jest.Mock).mockResolvedValue(true);

      await expect(
        service.login({ email: 'nimeni@ex.com', password: 'x' }),
      ).rejects.toThrow('Email sau parolă incorectă.');
      expect(argon2.verify).toHaveBeenCalledWith(DUMMY_PASSWORD_HASH, 'x');
    });

    it('hash stricat în DB: 401 generic (nu 500) și eroarea e logată fără email', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...mockUser, passwordHash: 'nu-e-hash' });
      (argon2.verify as jest.Mock).mockRejectedValue(new Error('pchstr must contain a $'));
      const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

      await expect(
        service.login({ email: mockUser.email, password: 'Parola123!' }),
      ).rejects.toThrow(new UnauthorizedException('Email sau parolă incorectă.'));

      expect(logged).toHaveBeenCalledTimes(1);
      const message = String(logged.mock.calls[0][0]);
      expect(message).toContain(mockUser.id);
      expect(message).toContain('pchstr must contain a $');
      expect(message).not.toContain(mockUser.email);
      expect(mockJwt.sign).not.toHaveBeenCalled();
      logged.mockRestore();
    });
  });

  describe('generateToken', () => {
    const env = process.env.JWT_EXPIRES_IN;
    afterEach(() => {
      if (env === undefined) delete process.env.JWT_EXPIRES_IN;
      else process.env.JWT_EXPIRES_IN = env;
    });

    it('generează JWT cu sub, email și rol', () => {
      service.generateToken('uuid-1', 'test@example.com', Role.ADMIN);

      expect(mockJwt.sign).toHaveBeenCalledWith(
        { sub: 'uuid-1', email: 'test@example.com', role: Role.ADMIN },
        expect.any(Object),
      );
    });

    it('expiresIn (secunde) vine din JWT_EXPIRES_IN, ca maxAge-ul cookie-ului', () => {
      process.env.JWT_EXPIRES_IN = '2 hours';
      service.generateToken('uuid-1', 'test@example.com', Role.ADMIN);
      expect(mockJwt.sign).toHaveBeenCalledWith(expect.any(Object), { expiresIn: 7200 });
    });

    it('implicit 7 zile când JWT_EXPIRES_IN lipsește', () => {
      delete process.env.JWT_EXPIRES_IN;
      service.generateToken('uuid-1', 'test@example.com', Role.ADMIN);
      expect(mockJwt.sign).toHaveBeenCalledWith(expect.any(Object), { expiresIn: 604_800 });
    });
  });
});
