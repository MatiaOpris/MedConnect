import { http, HttpResponse } from 'msw';
import { describe, it, expect } from 'vitest';
import { server } from '@/mocks/server';
import { searchDoctors, sortDoctorsByName, FALLBACK_DOCTORS } from './doctorProfileApi';

describe('searchDoctors', () => {
  it('sends page, limit and sort in the query string', async () => {
    let url: URL | undefined;
    server.use(
      http.get('/api/doctors/search', ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ data: [], meta: { total: 0, page: 2, limit: 5, totalPages: 0 } });
      }),
    );

    await searchDoctors({ page: 2, limit: 5, sort: 'name_desc' });

    expect(url?.searchParams.get('page')).toBe('2');
    expect(url?.searchParams.get('limit')).toBe('5');
    expect(url?.searchParams.get('sort')).toBe('name_desc');
  });

  it('omits sort when not set', async () => {
    let url: URL | undefined;
    server.use(
      http.get('/api/doctors/search', ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
      }),
    );

    await searchDoctors({});

    expect(url?.searchParams.has('sort')).toBe(false);
  });

  it('offline fallback sorts and paginates in memory', async () => {
    server.use(http.get('/api/doctors/search', () => HttpResponse.error()));

    const asc = FALLBACK_DOCTORS.map((d) => d.user.lastName).sort();
    const page1 = await searchDoctors({ page: 1, limit: 3, sort: 'name_desc' });
    const page2 = await searchDoctors({ page: 2, limit: 3, sort: 'name_desc' });

    expect(page1.data.map((d) => d.user.lastName)).toEqual(asc.slice().reverse().slice(0, 3));
    expect(page2.data.map((d) => d.user.lastName)).toEqual(asc.slice().reverse().slice(3));
    expect(page1.meta).toEqual({ total: 4, page: 1, limit: 3, totalPages: 2 });
    expect(page2.meta.page).toBe(2);
  });
});

describe('searchDoctors consultationType', () => {
  it('sends consultationType only when set', async () => {
    const urls: URL[] = [];
    server.use(
      http.get('/api/doctors/search', ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({ data: [], meta: { total: 0, page: 1, limit: 10, totalPages: 0 } });
      }),
    );

    await searchDoctors({ consultationType: 'ONLINE' });
    await searchDoctors({});

    expect(urls[0].searchParams.get('consultationType')).toBe('ONLINE');
    expect(urls[1].searchParams.has('consultationType')).toBe(false);
  });

  it('offline fallback filters by consultation type before paginating', async () => {
    server.use(http.get('/api/doctors/search', () => HttpResponse.error()));
    const onlineOnly = {
      ...FALLBACK_DOCTORS[0],
      id: 'doc-online-only',
      consultationTypes: [{ type: 'ONLINE' as const, durationMinutes: 15, price: 100 }],
    };
    FALLBACK_DOCTORS.push(onlineOnly);
    try {
      const online = await searchDoctors({ consultationType: 'ONLINE' });
      const inPerson = await searchDoctors({ consultationType: 'IN_PERSON' });

      expect(online.meta.total).toBe(FALLBACK_DOCTORS.length);
      expect(inPerson.meta.total).toBe(FALLBACK_DOCTORS.length - 1);
      expect(inPerson.data.some((d) => d.id === 'doc-online-only')).toBe(false);
    } finally {
      FALLBACK_DOCTORS.pop();
    }
  });
});

describe('sortDoctorsByName', () => {
  const d = (id: string, firstName: string, lastName: string) => ({ id, user: { firstName, lastName } });

  it('orders by last name, first name, then id ascending in both directions', () => {
    const list = [d('2', 'Ana', 'Pop'), d('1', 'Ana', 'Pop'), d('3', 'Bob', 'Alb')];

    expect(sortDoctorsByName(list, 'name_asc').map((x) => x.id)).toEqual(['3', '1', '2']);
    expect(sortDoctorsByName(list, 'name_desc').map((x) => x.id)).toEqual(['1', '2', '3']);
  });
});
