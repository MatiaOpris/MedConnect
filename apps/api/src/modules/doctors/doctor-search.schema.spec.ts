import { doctorSearchSchema } from '@medconnect/shared';

const messages = (input: unknown) => {
  const result = doctorSearchSchema.safeParse(input);
  return result.success ? null : result.error.issues.map((i) => i.message);
};

describe('doctorSearchSchema', () => {
  it('aplică valorile implicite', () => {
    expect(doctorSearchSchema.parse({})).toMatchObject({ page: 1, limit: 10, sort: 'name_asc' });
  });

  it('convertește page și limit din string', () => {
    expect(doctorSearchSchema.parse({ page: '2', limit: '5', sort: 'name_desc' })).toMatchObject({
      page: 2,
      limit: 5,
      sort: 'name_desc',
    });
  });

  it.each([{ page: '0' }, { page: 'abc' }, { page: '1.5' }])('respinge page invalid %j', (input) => {
    expect(messages(input)).toEqual(['Pagina trebuie să fie un număr întreg mai mare sau egal cu 1']);
  });

  it.each([{ limit: '0' }, { limit: '51' }, { limit: 'abc' }])('respinge limit invalid %j', (input) => {
    expect(messages(input)).toEqual(['Dimensiunea paginii trebuie să fie între 1 și 50']);
  });

  it('respinge sort invalid', () => {
    expect(messages({ sort: 'rating' })).toEqual(['Sortarea trebuie să fie name_asc sau name_desc']);
  });

  describe('consultationType', () => {
    it.each(['IN_PERSON', 'ONLINE'])('acceptă %s', (value) => {
      expect(doctorSearchSchema.parse({ consultationType: value }).consultationType).toBe(value);
    });

    it('șirul gol devine undefined', () => {
      expect(doctorSearchSchema.parse({ consultationType: '' }).consultationType).toBeUndefined();
    });

    it('lipsa parametrului lasă consultationType undefined', () => {
      expect(doctorSearchSchema.parse({}).consultationType).toBeUndefined();
    });

    it.each(['VIDEO', 'online'])('respinge %s cu mesaj în română', (value) => {
      expect(messages({ consultationType: value })).toEqual([
        'Tipul consultației trebuie să fie IN_PERSON sau ONLINE',
      ]);
    });
  });
});
