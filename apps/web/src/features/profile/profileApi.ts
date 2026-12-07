import type { UpdateProfileInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export interface ContactProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
  medicalRecord?: MedicalRecordData | null;
}

export interface MedicalRecordData {
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  updatedAt?: string;
}

export const profileApi = {
  get(token: string | null) {
    return fetchApi<ContactProfile>('/users/profile', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },

  update(data: UpdateProfileInput, token: string | null) {
    return fetchApi<ContactProfile>('/users/profile', {
      method: 'PUT',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify(data),
    });
  },
  updateMedicalRecord(data: MedicalRecordData, token: string | null) {
    return fetchApi<MedicalRecordData>('/users/medical-record', {
      method: 'PUT',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify({ allergies: data.allergies, chronicConditions: data.chronicConditions, currentMedications: data.currentMedications }),
    });
  },

  exportData(token: string | null) {
    return fetchApi<Record<string, unknown>>('/users/me/export', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },

  deleteAccount(token: string | null) {
    return fetchApi<{ success: boolean }>('/users/me', {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },
};
