import { fetchApi } from '@/services/api';
import type { ScheduleException, ScheduleExceptionInput } from './scheduleExceptions';

const endpoint = '/doctors/me/schedule-exceptions';
const headers = (token: string | null) => token ? { Authorization: `Bearer ${token}` } : undefined;

// Frontend mock contract. The backend does not implement these routes yet.
export const scheduleExceptionsApi = {
  list(token: string | null) {
    return fetchApi<ScheduleException[]>(endpoint, { headers: headers(token) });
  },
  create(input: ScheduleExceptionInput, token: string | null) {
    return fetchApi<ScheduleException>(endpoint, {
      method: 'POST', headers: headers(token), body: JSON.stringify(input),
    });
  },
  remove(id: string, token: string | null) {
    return fetchApi<{ id: string }>(`${endpoint}/${encodeURIComponent(id)}`, {
      method: 'DELETE', headers: headers(token),
    });
  },
};
