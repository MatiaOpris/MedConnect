import { http, HttpResponse } from 'msw';
import { breakInputSchema, leaveInputSchema } from '@medconnect/shared';
import { overlapsTimeOff, type DoctorBreak, type DoctorLeave } from '../features/schedule/timeOffApi';

interface TimeOffUser { role: string; breaks?: DoctorBreak[]; leaves?: DoctorLeave[] }

export function createTimeOffHandlers<T extends TimeOffUser>(getUser: (request: Request) => T | undefined, saveUser: (user: T) => boolean) {
  return (['breaks', 'leaves'] as const).flatMap((kind) => [
    http.get(`/api/doctors/me/${kind}`, ({ request }) => {
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 });
      return HttpResponse.json(user[kind] ?? []);
    }),
    http.post(`/api/doctors/me/${kind}`, async ({ request }) => {
      const body = await request.json().catch(() => null);
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 });
      const parsed = kind === 'breaks'
        ? breakInputSchema.transform((data) => ({ kind: 'breaks' as const, data })).safeParse(body)
        : leaveInputSchema.transform((data) => ({ kind: 'leaves' as const, data })).safeParse(body);
      if (!parsed.success) return HttpResponse.json({ message: 'Interval invalid.' }, { status: 400 });
      if (parsed.data.kind === 'leaves' && parsed.data.data.endDate < new Date().toISOString().slice(0, 10)) {
        return HttpResponse.json({ message: 'Concediul nu poate avea ultima zi în trecut.' }, { status: 400 });
      }
      if (overlapsTimeOff(parsed.data, { breaks: user.breaks ?? [], leaves: user.leaves ?? [] })) {
        return HttpResponse.json({ message: 'Intervalele se suprapun.' }, { status: 409 });
      }
      const item = { ...parsed.data.data, id: crypto.randomUUID() };
      if (!saveUser({ ...user, [kind]: [...(user[kind] ?? []), item] })) {
        return HttpResponse.json({ message: 'Stocarea este indisponibilă.' }, { status: 503 });
      }
      return HttpResponse.json(item, { status: 201 });
    }),
    http.delete(`/api/doctors/me/${kind}/:id`, ({ request, params }) => {
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 });
      const items = user[kind] ?? [];
      if (!items.some(({ id }) => id === params.id)) return HttpResponse.json({ message: 'Intervalul nu a fost găsit.' }, { status: 404 });
      if (!saveUser({ ...user, [kind]: items.filter(({ id }) => id !== params.id) })) {
        return HttpResponse.json({ message: 'Stocarea este indisponibilă.' }, { status: 503 });
      }
      return HttpResponse.json({ deleted: true });
    }),
  ]);
}
