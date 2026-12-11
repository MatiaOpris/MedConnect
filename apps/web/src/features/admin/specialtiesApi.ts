import type { CreateSpecialtyInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';
import type { SpecialtyItem } from '../doctors/doctorProfileApi';

const headers = (token: string | null) => token ? { Authorization: `Bearer ${token}` } : undefined;

export const specialtiesApi = {
  list(token: string | null) {
    return fetchApi<SpecialtyItem[]>('/specialties', { headers: headers(token) });
  },
  save(data: CreateSpecialtyInput, id: string | undefined, token: string | null) {
    return fetchApi<SpecialtyItem>(id ? `/specialties/${encodeURIComponent(id)}` : '/specialties', {
      method: id ? 'PATCH' : 'POST',
      headers: headers(token),
      body: JSON.stringify(data),
    });
  },
};
