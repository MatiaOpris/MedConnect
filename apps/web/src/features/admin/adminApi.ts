import { fetchApi } from '@/services/api';

export type DoctorStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export interface AdminDoctor {
  id: string;
  clinicName: string;
  city: string;
  approvalStatus: DoctorStatus;
  user: { firstName: string; lastName: string; email: string };
  specialties: { specialty: { name: string } }[];
}

export const adminApi = {
  doctors(token: string | null) {
    return fetchApi<AdminDoctor[]>('/admin/doctors', { headers: token ? { Authorization: `Bearer ${token}` } : undefined });
  },
  update(id: string, status: 'APPROVED' | 'SUSPENDED', token: string | null) {
    return fetchApi<AdminDoctor>(`/admin/doctors/${encodeURIComponent(id)}/status`, {
      method: 'PATCH', headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify({ status }),
    });
  },
};
