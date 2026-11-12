import type { UpdateProfileInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export interface ContactProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phoneNumber: string | null;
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
};
