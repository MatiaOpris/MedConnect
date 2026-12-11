import { fetchApi } from '@/services/api';

export type DoctorStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';
export interface AdminDoctor {
  id: string;
  clinicName: string;
  city: string;
  approvalStatus: DoctorStatus;
  user: { firstName: string; lastName: string; email?: string };
  specialties?: { specialty: { name: string } }[];
}
interface ApprovedDoctorsPage { data: AdminDoctor[]; meta: { totalPages: number } }
const headers = (token: string | null) => token ? { Authorization: `Bearer ${token}` } : undefined;

export const adminApi = {
  async doctors(token: string | null) {
    // Use existing backend routes; there is no all-status admin list endpoint yet.
    const [pending, first] = await Promise.all([
      fetchApi<AdminDoctor[]>('/admin/pending-doctors', { headers: headers(token) }),
      fetchApi<ApprovedDoctorsPage>('/doctors/search?limit=50&page=1', { headers: headers(token) }),
    ]);
    const approved = [...first.data];
    for (let page = 2; page <= first.meta.totalPages; page++) {
      const next = await fetchApi<ApprovedDoctorsPage>(`/doctors/search?limit=50&page=${page}`, { headers: headers(token) });
      approved.push(...next.data);
    }
    return [...new Map([...approved.map((doctor) => ({ ...doctor, approvalStatus: 'APPROVED' as const })), ...pending]
      .map((doctor) => [doctor.id, doctor])).values()];
  },
  update(id: string, status: 'APPROVED' | 'SUSPENDED', token: string | null) {
    return fetchApi<AdminDoctor>(`/admin/doctors/${encodeURIComponent(id)}/status`, {
      method: 'PATCH', headers: headers(token), body: JSON.stringify({ status }),
    });
  },
};
