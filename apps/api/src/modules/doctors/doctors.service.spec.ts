import { Test, TestingModule } from '@nestjs/testing';
import { DoctorApprovalStatus } from '@prisma/client';
import { ConsultationType } from '@medconnect/shared';
import { DoctorsService } from './doctors.service';
import { PrismaService } from '../../database/prisma.service';

const mockPrisma = {
  doctorProfile: {
    count: jest.fn(),
    findMany: jest.fn(),
  },
};

describe('DoctorsService.searchDoctors', () => {
  let service: DoctorsService;

  const lastFindManyArgs = () => mockPrisma.doctorProfile.findMany.mock.calls[0][0];

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrisma.doctorProfile.count.mockResolvedValue(0);
    mockPrisma.doctorProfile.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [DoctorsService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get(DoctorsService);
  });

  it('filtrează întotdeauna doar medicii aprobați', async () => {
    await service.searchDoctors({ page: 1, limit: 10 });

    expect(lastFindManyArgs().where).toEqual({ approvalStatus: DoctorApprovalStatus.APPROVED });
    expect(mockPrisma.doctorProfile.count).toHaveBeenCalledWith({
      where: { approvalStatus: DoctorApprovalStatus.APPROVED },
    });
  });

  it('filtrează după specialitate', async () => {
    await service.searchDoctors({ specialtyId: 'spec-1', page: 1, limit: 10 });

    expect(lastFindManyArgs().where).toMatchObject({
      approvalStatus: DoctorApprovalStatus.APPROVED,
      specialties: { some: { specialtyId: 'spec-1' } },
    });
  });

  it('filtrează după oraș, fără a ține cont de majuscule', async () => {
    await service.searchDoctors({ city: 'cluj', page: 1, limit: 10 });

    expect(lastFindManyArgs().where.city).toEqual({ contains: 'cluj', mode: 'insensitive' });
  });

  it('un singur cuvânt caută în prenume, nume și clinică', async () => {
    await service.searchDoctors({ query: 'Popescu', page: 1, limit: 10 });

    expect(lastFindManyArgs().where.AND).toEqual([
      {
        OR: [
          { user: { firstName: { contains: 'Popescu', mode: 'insensitive' } } },
          { user: { lastName: { contains: 'Popescu', mode: 'insensitive' } } },
          { clinicName: { contains: 'Popescu', mode: 'insensitive' } },
        ],
      },
    ]);
  });

  it('escapează wildcard-urile LIKE din căutare și din oraș', async () => {
    await service.searchDoctors({ query: '50%_x', city: 'a_b', page: 1, limit: 10 });

    const { where } = lastFindManyArgs();
    expect(where.AND[0].OR[0].user.firstName.contains).toBe('50\\%\\_x');
    expect(where.city.contains).toBe('a\\_b');
  });

  it('numele complet devine o condiție per cuvânt (toate trebuie să se potrivească)', async () => {
    await service.searchDoctors({ query: '  Ion   Popescu ', page: 1, limit: 10 });

    expect(lastFindManyArgs().where.AND).toHaveLength(2);
  });

  it('ignoră titlul „Dr." din căutare', async () => {
    await service.searchDoctors({ query: 'Dr. Popescu', page: 1, limit: 10 });

    expect(lastFindManyArgs().where.AND).toHaveLength(1);
  });

  it('ignoră filtrele goale sau formate doar din spații', async () => {
    await service.searchDoctors({ query: '   ', city: '  ', specialtyId: ' ', page: 1, limit: 10 });

    expect(lastFindManyArgs().where).toEqual({ approvalStatus: DoctorApprovalStatus.APPROVED });
  });

  it('combină specialitatea, orașul și numele', async () => {
    await service.searchDoctors({
      query: 'Ana',
      city: 'Cluj',
      specialtyId: 'spec-2',
      page: 1,
      limit: 10,
    });

    const { where } = lastFindManyArgs();
    expect(where.approvalStatus).toBe(DoctorApprovalStatus.APPROVED);
    expect(where.city).toBeDefined();
    expect(where.specialties).toBeDefined();
    expect(where.AND).toHaveLength(1);
  });

  it('folosește o ordine stabilă pentru paginare', async () => {
    await service.searchDoctors({ page: 1, limit: 10 });

    expect(lastFindManyArgs().orderBy).toEqual([
      { user: { lastName: 'asc' } },
      { user: { firstName: 'asc' } },
      { id: 'asc' },
    ]);
  });

  it('calculează skip/take și meta de paginare', async () => {
    mockPrisma.doctorProfile.count.mockResolvedValue(25);

    const result = await service.searchDoctors({ page: 3, limit: 10 });

    expect(lastFindManyArgs()).toMatchObject({ skip: 20, take: 10 });
    expect(result.meta).toEqual({ total: 25, page: 3, limit: 10, totalPages: 3 });
  });

  it('fără sort folosește ordinea name_asc', async () => {
    await service.searchDoctors({ page: 1, limit: 10 });

    expect(lastFindManyArgs().orderBy).toEqual([
      { user: { lastName: 'asc' } },
      { user: { firstName: 'asc' } },
      { id: 'asc' },
    ]);
  });

  it('sort name_desc inversează numele și păstrează id asc', async () => {
    await service.searchDoctors({ page: 1, limit: 10, sort: 'name_desc' });

    expect(lastFindManyArgs().orderBy).toEqual([
      { user: { lastName: 'desc' } },
      { user: { firstName: 'desc' } },
      { id: 'asc' },
    ]);
  });

  it('ultima pagină parțială dă totalPages corect', async () => {
    mockPrisma.doctorProfile.count.mockResolvedValue(21);

    const result = await service.searchDoctors({ page: 3, limit: 10 });

    expect(result.meta).toEqual({ total: 21, page: 3, limit: 10, totalPages: 3 });
  });

  it('o pagină peste ultima calculează skip corect', async () => {
    mockPrisma.doctorProfile.count.mockResolvedValue(3);

    const result = await service.searchDoctors({ page: 5, limit: 2 });

    expect(lastFindManyArgs()).toMatchObject({ skip: 8, take: 2 });
    expect(result.meta).toEqual({ total: 3, page: 5, limit: 2, totalPages: 2 });
  });

  it('filtrează după tipul de consultație, combinat cu celelalte filtre', async () => {
    await service.searchDoctors({
      consultationType: ConsultationType.ONLINE,
      city: 'cluj',
      specialtyId: 'spec-1',
      query: 'ion',
      page: 1,
      limit: 10,
    });

    const expected = expect.objectContaining({
      consultationTypes: { some: { type: 'ONLINE' } },
      city: { contains: 'cluj', mode: 'insensitive' },
      specialties: { some: { specialtyId: 'spec-1' } },
    });
    expect(lastFindManyArgs().where).toEqual(expected);
    expect(mockPrisma.doctorProfile.count).toHaveBeenCalledWith({ where: expected });
  });

  it('fără tip de consultație, where nu conține consultationTypes', async () => {
    await service.searchDoctors({ city: 'cluj', page: 1, limit: 10 });

    expect(lastFindManyArgs().where).not.toHaveProperty('consultationTypes');
  });
});
