import { fetchApi } from '@/services/api';

export interface DoctorProfileDetails {
  id: string;
  clinicName: string;
  city: string;
  experienceYears: number;
  bio: string | null;
  user: { firstName: string; lastName: string };
  specialties: { specialty: { id: string; name: string } }[];
  consultationTypes: {
    type: 'ONLINE' | 'IN_PERSON';
    durationMinutes: number;
    price: number | string;
  }[];
}

export function getDoctorProfile(id: string) {
  return fetchApi<DoctorProfileDetails>(`/doctors/${encodeURIComponent(id)}`);
}
