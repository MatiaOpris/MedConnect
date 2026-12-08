import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConsultationType, DoctorApprovalStatus, PrismaClient, Role } from '@prisma/client';
import request from 'supertest';
import { PrismaService } from '../../database/prisma.service';
import { HttpExceptionFilter } from '../../common/filters/http-exception.filter';
import { DoctorsController } from './doctors.controller';
import { DoctorsService } from './doctors.service';

/**
 * Căutarea de medici pe PostgreSQL real, prin HTTP.
 * Rulează în CI (CI=true) sau local cu RUN_DB_TESTS=1 (vezi appointments.constraints.spec.ts).
 */
const enabled = Boolean(process.env.CI) || process.env.RUN_DB_TESTS === '1';
const describeDb = enabled ? describe : describe.skip;

describeDb('GET /api/doctors/search (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const cluj = `Cluj-${runId}`;
  const iasi = `Iasi-${runId}`;
  const createdUserIds: string[] = [];
  const specialtyIds: Record<'cardio' | 'derma', string> = { cardio: '', derma: '' };
  let app: INestApplication;

  const createDoctor = async (opts: {
    firstName: string;
    lastName: string;
    city: string;
    status: DoctorApprovalStatus;
    specialty: 'cardio' | 'derma';
    clinicName?: string;
  }) => {
    const user = await prisma.user.create({
      data: {
        email: `db-test-${runId}-${createdUserIds.length}@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: opts.firstName,
        lastName: opts.lastName,
        role: Role.DOCTOR,
        doctorProfile: {
          create: {
            clinicName: opts.clinicName ?? `Clinica ${runId}`,
            city: opts.city,
            approvalStatus: opts.status,
            specialties: { create: [{ specialtyId: specialtyIds[opts.specialty] }] },
          },
        },
      },
    });
    createdUserIds.push(user.id);
  };

  const search = async (params: Record<string, string | number>) => {
    const res = await request(app.getHttpServer()).get('/api/doctors/search').query(params);
    return res;
  };
  const namesOf = (res: request.Response) =>
    (res.body.data as Array<{ user: { lastName: string } }>).map((d) => d.user.lastName);

  beforeAll(async () => {
    const cardio = await prisma.specialty.create({ data: { name: `Cardio-${runId}` } });
    const derma = await prisma.specialty.create({ data: { name: `Derma-${runId}` } });
    specialtyIds.cardio = cardio.id;
    specialtyIds.derma = derma.id;

    // Toate numele conțin runId, ca să izolăm datele testului de orice alte date din bază.
    await createDoctor({ firstName: 'Ion', lastName: `Alfa${runId}`, city: cluj, status: 'APPROVED', specialty: 'cardio' });
    await createDoctor({ firstName: 'Ana', lastName: `Beta${runId}`, city: cluj, status: 'APPROVED', specialty: 'derma' });
    await createDoctor({ firstName: 'Ion', lastName: `Gama${runId}`, city: iasi, status: 'APPROVED', specialty: 'derma' });
    await createDoctor({ firstName: 'Radu', lastName: `Delta${runId}`, city: cluj, status: 'PENDING', specialty: 'cardio' });
    await createDoctor({ firstName: 'Maria', lastName: `Epsilon${runId}`, city: cluj, status: 'SUSPENDED', specialty: 'cardio' });

    const moduleRef = await Test.createTestingModule({
      controllers: [DoctorsController],
      providers: [DoctorsService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.specialty.deleteMany({ where: { id: { in: Object.values(specialtyIds) } } });
    await prisma.$disconnect();
  });

  it('returnează doar medicii aprobați (nu cei în așteptare sau suspendați)', async () => {
    const res = await search({ query: runId });

    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual([`Alfa${runId}`, `Beta${runId}`, `Gama${runId}`]);
    expect(res.body.meta.total).toBe(3);
  });

  it('filtrează după oraș', async () => {
    const res = await search({ city: cluj });

    expect(namesOf(res)).toEqual([`Alfa${runId}`, `Beta${runId}`]);
  });

  it('orașul se caută fără a ține cont de majuscule', async () => {
    const res = await search({ city: cluj.toUpperCase() });

    expect(namesOf(res)).toEqual([`Alfa${runId}`, `Beta${runId}`]);
  });

  it('filtrează după specialitate', async () => {
    const res = await search({ query: runId, specialtyId: specialtyIds.derma });

    expect(namesOf(res)).toEqual([`Beta${runId}`, `Gama${runId}`]);
  });

  it('filtrează după nume (prenume)', async () => {
    const res = await search({ query: `Ion ${runId}` });

    expect(namesOf(res)).toEqual([`Alfa${runId}`, `Gama${runId}`]);
  });

  it('găsește un medic după numele complet', async () => {
    const res = await search({ query: `Ana Beta${runId}` });

    expect(namesOf(res)).toEqual([`Beta${runId}`]);
  });

  it('ignoră prefixul „Dr." din căutare', async () => {
    const res = await search({ query: `Dr. Beta${runId}` });

    expect(namesOf(res)).toEqual([`Beta${runId}`]);
  });

  it('combină specialitatea, orașul și numele', async () => {
    const res = await search({ query: 'Ion', city: iasi, specialtyId: specialtyIds.derma });

    expect(namesOf(res)).toEqual([`Gama${runId}`]);
  });

  it('combinația fără potrivire returnează o listă goală, nu o eroare', async () => {
    const res = await search({ city: iasi, specialtyId: specialtyIds.cardio });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('caracterele % și _ sunt tratate literal, nu ca wildcard', async () => {
    const res = await search({ query: '%', city: cluj });

    expect(res.body.data).toEqual([]);
  });

  it('paginarea este stabilă și nu repetă medici între pagini', async () => {
    const page1 = await search({ query: runId, limit: 2, page: 1 });
    const page2 = await search({ query: runId, limit: 2, page: 2 });

    expect(namesOf(page1)).toEqual([`Alfa${runId}`, `Beta${runId}`]);
    expect(namesOf(page2)).toEqual([`Gama${runId}`]);
    expect(page1.body.meta).toMatchObject({ total: 3, totalPages: 2, limit: 2, page: 1 });
  });

  it('sort=name_desc paginează descrescător fără duplicate', async () => {
    const page1 = await search({ query: runId, limit: 2, page: 1, sort: 'name_desc' });
    const page2 = await search({ query: runId, limit: 2, page: 2, sort: 'name_desc' });

    expect(namesOf(page1)).toEqual([`Gama${runId}`, `Beta${runId}`]);
    expect(namesOf(page2)).toEqual([`Alfa${runId}`]);
  });

  it('o pagină peste ultima returnează 200 cu listă goală și total corect', async () => {
    const res = await search({ query: runId, limit: 2, page: 9 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toMatchObject({ total: 3, page: 9, limit: 2 });
  });

  it('sort invalid și page=0 returnează 400 cu mesaje array', async () => {
    const badSort = await search({ sort: 'invalid' });
    const badPage = await search({ page: 0 });

    expect(badSort.status).toBe(400);
    expect(Array.isArray(badSort.body.message)).toBe(true);
    expect(badPage.status).toBe(400);
    expect(Array.isArray(badPage.body.message)).toBe(true);
  });

  it('parametri invalizi returnează 400 cu mesaj, nu 500', async () => {
    const res = await search({ limit: 500 });

    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.message)).toBe(true);
  });
});

describeDb('GET /api/doctors/search?consultationType (PostgreSQL)', () => {
  const prisma = new PrismaClient();
  const runId = randomUUID().slice(0, 8);
  const city = `Brasov-${runId}`;
  const createdUserIds: string[] = [];
  let app: INestApplication;

  const createDoctor = async (
    lastName: string,
    status: DoctorApprovalStatus,
    types: ConsultationType[],
  ) => {
    const user = await prisma.user.create({
      data: {
        email: `db-ct-${runId}-${createdUserIds.length}@test.invalid`,
        passwordHash: 'not-a-real-hash',
        firstName: 'Test',
        lastName: `${lastName}${runId}`,
        role: Role.DOCTOR,
        doctorProfile: {
          create: {
            clinicName: `Clinica ${runId}`,
            city,
            approvalStatus: status,
            consultationTypes: {
              create: types.map((type) => ({ type, durationMinutes: 30, price: 100 })),
            },
          },
        },
      },
    });
    createdUserIds.push(user.id);
  };

  const search = (params: Record<string, string | number>) =>
    request(app.getHttpServer()).get('/api/doctors/search').query({ query: runId, ...params });
  const namesOf = (res: request.Response) =>
    (res.body.data as Array<{ user: { lastName: string } }>).map((d) => d.user.lastName);

  beforeAll(async () => {
    await createDoctor('A', 'APPROVED', ['ONLINE', 'IN_PERSON']);
    await createDoctor('B', 'APPROVED', ['IN_PERSON']);
    await createDoctor('C', 'APPROVED', []);
    await createDoctor('D', 'PENDING', ['ONLINE']);

    const moduleRef = await Test.createTestingModule({
      controllers: [DoctorsController],
      providers: [DoctorsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  it('ONLINE returnează doar medicul aprobat cu acest tip', async () => {
    const res = await search({ consultationType: 'ONLINE' });

    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual([`A${runId}`]);
    expect(res.body.meta.total).toBe(1);
  });

  it('IN_PERSON returnează medicii A și B', async () => {
    const res = await search({ consultationType: 'IN_PERSON' });

    expect(namesOf(res)).toEqual([`A${runId}`, `B${runId}`]);
    expect(res.body.meta.total).toBe(2);
  });

  it('fără filtru (sau gol) returnează A, B și C', async () => {
    const none = await search({});
    const empty = await search({ consultationType: '' });

    expect(namesOf(none)).toEqual([`A${runId}`, `B${runId}`, `C${runId}`]);
    expect(namesOf(empty)).toEqual(namesOf(none));
    expect(none.body.meta.total).toBe(3);
  });

  it('se combină cu orașul și paginarea, iar total numără doar rezultatele filtrate', async () => {
    const res = await search({ consultationType: 'IN_PERSON', city, limit: 1, page: 2 });

    expect(res.status).toBe(200);
    expect(namesOf(res)).toEqual([`B${runId}`]);
    expect(res.body.meta).toMatchObject({ total: 2, page: 2, limit: 1, totalPages: 2 });
  });

  it('VIDEO returnează 400 cu mesaj array', async () => {
    const res = await search({ consultationType: 'VIDEO' });

    expect(res.status).toBe(400);
    expect(Array.isArray(res.body.message)).toBe(true);
    expect(res.body.message).toContain('Tipul consultației trebuie să fie IN_PERSON sau ONLINE');
  });
});
