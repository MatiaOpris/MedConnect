import { fetchApi } from '@/services/api';
import type { DoctorProfileDetails } from '../doctors/doctorProfileApi';
import { FALLBACK_DOCTORS } from '../doctors/doctorProfileApi';

export type AppointmentStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'REJECTED' | 'COMPLETED';
export type ConsultationType = 'ONLINE' | 'IN_PERSON';

export interface ConsultationNoteItem {
  id?: string;
  diagnosis: string;
  clinicalNotes?: string;
  recommendations: string;
  aiSummary?: string | null;
}

export interface AppointmentItem {
  id: string;
  patientId: string;
  doctorId: string;
  specialtyId: string;
  type: ConsultationType;
  status: AppointmentStatus;
  startTime: string;
  endTime: string;
  price: number | string;
  videoRoomUrl?: string | null;
  cancellationReason?: string | null;
  doctor: DoctorProfileDetails;
  specialty: {
    id: string;
    name: string;
    description?: string | null;
  };
  consultationNote?: ConsultationNoteItem | null;
}

export interface CreateAppointmentPayload {
  doctorId: string;
  specialtyId: string;
  type: ConsultationType;
  startTime: string;
}

let localFallbackAppointments: AppointmentItem[] = [
  {
    id: 'app-1',
    patientId: 'patient-1',
    doctorId: 'doc-1',
    specialtyId: 'spec-1',
    type: 'ONLINE',
    status: 'CONFIRMED',
    startTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 20 * 60 * 1000).toISOString(),
    price: 180,
    videoRoomUrl: 'https://medconnect.daily.co/medconnect-doc-1-room',
    doctor: FALLBACK_DOCTORS[0],
    specialty: { id: 'spec-1', name: 'Cardiologie' },
  },
  {
    id: 'app-2',
    patientId: 'patient-1',
    doctorId: 'doc-2',
    specialtyId: 'spec-2',
    type: 'IN_PERSON',
    status: 'PENDING',
    startTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    endTime: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000).toISOString(),
    price: 200,
    doctor: FALLBACK_DOCTORS[1],
    specialty: { id: 'spec-2', name: 'Dermatologie' },
  },
];

export async function getPatientAppointments(): Promise<AppointmentItem[]> {
  try {
    return await fetchApi<AppointmentItem[]>('/appointments/my-patient');
  } catch {
    return localFallbackAppointments;
  }
}

export async function createAppointment(payload: CreateAppointmentPayload): Promise<AppointmentItem> {
  try {
    return await fetchApi<AppointmentItem>('/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    const doc = FALLBACK_DOCTORS.find((d) => d.id === payload.doctorId) || FALLBACK_DOCTORS[0];
    const spec = doc.specialties.find((s) => s.specialty.id === payload.specialtyId)?.specialty || doc.specialties[0]?.specialty || { id: payload.specialtyId, name: 'Consultație' };
    const consultType = doc.consultationTypes.find((t) => t.type === payload.type);
    const duration = consultType?.durationMinutes || 30;
    const price = consultType ? Number(consultType.price) : Number(doc.consultationFee || 150);
    const start = new Date(payload.startTime);
    const end = new Date(start.getTime() + duration * 60 * 1000);

    const created: AppointmentItem = {
      id: `app-${Date.now()}`,
      patientId: 'patient-1',
      doctorId: doc.id,
      specialtyId: spec.id,
      type: payload.type,
      status: 'PENDING',
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      price,
      videoRoomUrl: payload.type === 'ONLINE' ? `https://medconnect.daily.co/medconnect-${doc.id}-${Date.now()}` : undefined,
      doctor: doc,
      specialty: spec,
    };
    localFallbackAppointments = [created, ...localFallbackAppointments];
    return created;
  }
}

export async function cancelAppointment(id: string, reason?: string): Promise<AppointmentItem> {
  try {
    return await fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  } catch {
    const app = localFallbackAppointments.find((a) => a.id === id);
    if (app) {
      app.status = 'CANCELLED';
      if (reason) app.cancellationReason = reason;
      return app;
    }
    throw new Error('Programarea nu a fost găsită.');
  }
}

export async function rescheduleAppointment(id: string, startTime: string): Promise<AppointmentItem> {
  try {
    return await fetchApi<AppointmentItem>(`/appointments/${encodeURIComponent(id)}/reschedule`, {
      method: 'PATCH',
      body: JSON.stringify({ startTime }),
    });
  } catch {
    const app = localFallbackAppointments.find((a) => a.id === id);
    if (app) {
      const newStart = new Date(startTime);
      const durationMs = new Date(app.endTime).getTime() - new Date(app.startTime).getTime();
      app.startTime = newStart.toISOString();
      app.endTime = new Date(newStart.getTime() + durationMs).toISOString();
      app.status = 'PENDING';
      return app;
    }
    throw new Error('Programarea nu a fost găsită.');
  }
}
