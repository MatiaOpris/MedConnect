import {
  UserRole,
  loginSchema,
  registerDoctorSchema,
  registerPatientSchema,
} from '@medconnect/shared';

const valid = {
  email: 'ion@x.com',
  password: 'Parola123',
  firstName: 'Ion',
  lastName: 'Popescu',
  gdprConsent: true,
};

describe('normalizarea emailului în schemele shared', () => {
  it('registerPatientSchema: trim + lowercase', () => {
    const out = registerPatientSchema.parse({ ...valid, email: '  Ion@X.COM ' });
    expect(out.email).toBe('ion@x.com');
  });

  it('loginSchema: trim + lowercase', () => {
    const out = loginSchema.parse({ email: ' Ion@X.com  ', password: 'Parola123' });
    expect(out.email).toBe('ion@x.com');
  });

  it('loginSchema: acceptă parolă scurtă, respinge parola goală', () => {
    expect(loginSchema.parse({ email: 'ion@x.com', password: 'abc' }).password).toBe('abc');
    expect(() => loginSchema.parse({ email: 'ion@x.com', password: '' })).toThrow();
  });

  it('registerDoctorSchema moștenește normalizarea', () => {
    const out = registerDoctorSchema.parse({
      ...valid,
      email: ' Dr@Clinica.RO ',
      role: UserRole.DOCTOR,
      clinicName: 'Clinica',
      city: 'Cluj',
      experienceYears: 3,
      consultationFee: 150,
      specialtyIds: ['s-1'],
    });
    expect(out.email).toBe('dr@clinica.ro');
  });

  it('respinge un email invalid', () => {
    expect(registerPatientSchema.safeParse({ ...valid, email: 'nu-e-email' }).success).toBe(false);
  });
});
