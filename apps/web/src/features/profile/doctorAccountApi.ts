import type { ConsultationTypeInput, UpdateDoctorProfileInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';
import type { DoctorProfileDetails, SpecialtyItem } from '../doctors/doctorProfileApi';

export interface DoctorConsultation extends Omit<ConsultationTypeInput, 'price'> {
  id: string;
  price: number | string;
}

export interface OwnDoctorProfile extends Omit<DoctorProfileDetails, 'consultationTypes'> {
  approvalStatus: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  consultationTypes: DoctorConsultation[];
}

export const doctorAccountApi = {
  get(token: string | null) {
    return fetchApi<OwnDoctorProfile>('/doctors/me', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },

  specialties() {
    return fetchApi<SpecialtyItem[]>('/specialties');
  },

  update(data: UpdateDoctorProfileInput, token: string | null) {
    return fetchApi<OwnDoctorProfile>('/doctors/me', {
      method: 'PATCH',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify(data),
    });
  },

  changeSpecialty(action: 'add' | 'remove', id: string, token: string | null) {
    const path = action === 'add' ? '/doctors/me/specialties' : `/doctors/me/specialties/${encodeURIComponent(id)}`;
    return fetchApi<SpecialtyItem[]>(path, {
      method: action === 'add' ? 'POST' : 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      ...(action === 'add' ? { body: JSON.stringify({ specialtyId: id }) } : {}),
    });
  },

  saveConsultation(data: ConsultationTypeInput, id: string | undefined, token: string | null) {
    return fetchApi<DoctorConsultation>(id ? `/doctors/me/consultation-types/${encodeURIComponent(id)}` : '/doctors/me/consultation-types', {
      method: id ? 'PUT' : 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify(id ? { durationMinutes: data.durationMinutes, price: data.price } : data),
    });
  },
};
