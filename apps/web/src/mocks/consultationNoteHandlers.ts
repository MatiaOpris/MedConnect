import { http, HttpResponse } from 'msw';
import { consultationNoteSchema } from '@medconnect/shared';
import type { MockAppointmentRecord } from './handlers';

export function patientAppointment(appointment: MockAppointmentRecord) {
  const note = appointment.consultationNote;
  return { ...appointment, consultationNote: note ? {
    diagnosis: note.diagnosis, recommendations: note.recommendations, aiSummary: note.aiSummary,
    createdAt: note.createdAt, updatedAt: note.updatedAt,
  } : note };
}

export function createConsultationNoteHandlers(getUser: (request: Request) => { id: string; role: string } | undefined, appointments: () => MockAppointmentRecord[]) {
  return [
    http.get('/api/appointments/:id/notes', ({ request, params }) => {
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      const appointment = appointments().find(({ id }) => id === params.id);
      if (!appointment) return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 });
      const doctor = user.role === 'doctor' && user.id === 'user-doctor-1' && appointment.id.startsWith('demo-');
      if (!doctor && !(user.role === 'patient' && user.id === appointment.patientId)) return HttpResponse.json({ message: 'Acces interzis.' }, { status: 403 });
      if (!appointment.consultationNote) return HttpResponse.json({ message: 'Notița nu există încă.' }, { status: 404 });
      return HttpResponse.json(doctor ? appointment.consultationNote : patientAppointment(appointment).consultationNote);
    }),
    http.post('/api/appointments/:id/notes', async ({ request, params }) => {
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      if (user.role !== 'doctor') return HttpResponse.json({ message: 'Acces restricționat medicilor.' }, { status: 403 });
      const appointment = appointments().find(({ id }) => id === params.id);
      if (!appointment) return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 });
      if (user.id !== 'user-doctor-1' || !appointment.id.startsWith('demo-')) return HttpResponse.json({ message: 'Acces interzis.' }, { status: 403 });
      const parsed = consultationNoteSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return HttpResponse.json({ message: 'Verifică datele notiței.' }, { status: 400 });
      if (appointment.status !== 'CONFIRMED' && appointment.status !== 'COMPLETED') return HttpResponse.json({ message: 'Starea programării nu permite salvarea.' }, { status: 409 });
      if (Date.parse(appointment.startTime) > Date.now()) return HttpResponse.json({ message: 'Consultația nu a început.' }, { status: 400 });
      const timestamp = new Date().toISOString();
      appointment.consultationNote = { ...parsed.data, aiSummary: parsed.data.aiSummary ?? null,
        id: appointment.consultationNote?.id ?? crypto.randomUUID(), appointmentId: appointment.id,
        createdAt: appointment.consultationNote?.createdAt ?? timestamp, updatedAt: timestamp };
      appointment.status = 'COMPLETED';
      return HttpResponse.json(appointment.consultationNote);
    }),
  ];
}
