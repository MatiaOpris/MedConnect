import { http, HttpResponse } from 'msw';
import { consultationNoteSchema } from '@medconnect/shared';
import { z } from 'zod';
import type { MockAppointmentRecord } from './handlers';

// Demo appointment IDs are readable strings rather than the UUIDs used by the API.
const summaryInputSchema = z.object({
  appointmentId: z.string().min(1),
  diagnosis: consultationNoteSchema.shape.diagnosis.optional(),
  recommendations: consultationNoteSchema.shape.recommendations.optional(),
}).strict().refine((value) => (value.diagnosis === undefined) === (value.recommendations === undefined));
const summaryDisclaimer = 'Rezumat orientativ generat automat. Verifică textul înainte de a-l transmite pacientului; acesta nu înlocuiește indicațiile medicului.';
const summarize = (diagnosis: string, recommendations: string) => `Pe înțelesul tău:\nDiagnostic: ${diagnosis}\nRecomandările medicului: ${recommendations}`;

export function patientAppointment(appointment: MockAppointmentRecord) {
  const note = appointment.consultationNote;
  return { ...appointment, consultationNote: note ? {
    diagnosis: note.diagnosis, recommendations: note.recommendations, aiSummary: note.aiSummary,
    createdAt: note.createdAt, updatedAt: note.updatedAt,
  } : note };
}

export function createConsultationNoteHandlers(getUser: (request: Request) => { id: string; role: string } | undefined, appointments: () => MockAppointmentRecord[]) {
  return [
    http.post('/api/ai/summarize', async ({ request }) => {
      const user = getUser(request);
      if (!user) return HttpResponse.json({ message: 'Autentificare necesară.' }, { status: 401 });
      const parsed = summaryInputSchema.safeParse(await request.json().catch(() => null));
      if (!parsed.success) return HttpResponse.json({ message: 'Verifică datele rezumatului.' }, { status: 400 });
      const input = parsed.data;
      const appointment = appointments().find(({ id }) => id === input.appointmentId);
      if (!appointment) return HttpResponse.json({ message: 'Programarea nu a fost găsită.' }, { status: 404 });
      const doctor = user.role === 'doctor' && user.id === 'user-doctor-1' && appointment.id.startsWith('demo-');
      const patient = user.role === 'patient' && user.id === appointment.patientId;
      if (!doctor && !patient) return HttpResponse.json({ message: 'Acces interzis.' }, { status: 403 });
      if (input.diagnosis !== undefined && input.recommendations !== undefined) {
        if (!doctor) return HttpResponse.json({ message: 'Doar medicul poate genera dintr-un draft.' }, { status: 403 });
        if (appointment.status !== 'CONFIRMED' && appointment.status !== 'COMPLETED') return HttpResponse.json({ message: 'Starea programării nu permite generarea.' }, { status: 409 });
        if (Date.parse(appointment.startTime) > Date.now()) return HttpResponse.json({ message: 'Consultația nu a început.' }, { status: 400 });
        return HttpResponse.json({ appointmentId: appointment.id, summary: summarize(input.diagnosis, input.recommendations), disclaimer: summaryDisclaimer, persisted: false });
      }
      const note = appointment.consultationNote;
      if (!note) return HttpResponse.json({ message: 'Notița nu există încă.' }, { status: 404 });
      const summary = !doctor && note.aiSummary ? note.aiSummary : summarize(note.diagnosis ?? '', note.recommendations);
      note.aiSummary = summary;
      return HttpResponse.json({ appointmentId: appointment.id, summary, disclaimer: summaryDisclaimer, persisted: true });
    }),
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
