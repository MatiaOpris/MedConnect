import type { UpdateWeeklyScheduleInput, WeeklyScheduleSlot } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

const endpoint = '/doctors/me/weekly-schedule';

export const scheduleApi = {
  get(token: string | null) {
    return fetchApi<WeeklyScheduleSlot[]>(endpoint, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },

  update(data: UpdateWeeklyScheduleInput, token: string | null) {
    return fetchApi<WeeklyScheduleSlot[]>(endpoint, {
      method: 'PUT',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: JSON.stringify(data),
    });
  },
};
