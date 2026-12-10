import type { BreakInput, LeaveInput } from '@medconnect/shared';
import { fetchApi } from '@/services/api';

export type DoctorBreak = BreakInput & { id: string };
export type DoctorLeave = LeaveInput & { id: string };
export interface TimeOff { breaks: DoctorBreak[]; leaves: DoctorLeave[] }
export type TimeOffInput = { kind: 'breaks'; data: BreakInput } | { kind: 'leaves'; data: LeaveInput };
const endpoint = '/doctors/me';
const headers = (token: string | null) => token ? { Authorization: `Bearer ${token}` } : undefined;

export const timeOffApi = {
  async list(token: string | null): Promise<TimeOff> {
    const [breaks, leaves] = await Promise.all([
      fetchApi<DoctorBreak[]>(`${endpoint}/breaks`, { headers: headers(token) }),
      fetchApi<DoctorLeave[]>(`${endpoint}/leaves`, { headers: headers(token) }),
    ]);
    return { breaks, leaves };
  },
  async create(input: TimeOffInput, token: string | null) {
    if (input.kind === 'breaks') return { kind: input.kind, item: await fetchApi<DoctorBreak>(`${endpoint}/breaks`, {
      method: 'POST', headers: headers(token), body: JSON.stringify(input.data),
    }) };
    return { kind: input.kind, item: await fetchApi<DoctorLeave>(`${endpoint}/leaves`, {
      method: 'POST', headers: headers(token), body: JSON.stringify(input.data),
    }) };
  },
  remove(kind: TimeOffInput['kind'], id: string, token: string | null) {
    return fetchApi<{ deleted: boolean }>(`${endpoint}/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: headers(token) });
  },
};

export function overlapsTimeOff(input: TimeOffInput, saved: TimeOff) {
  if (input.kind === 'breaks') return saved.breaks.some((item) => item.dayOfWeek === input.data.dayOfWeek
    && item.startTime < input.data.endTime && item.endTime > input.data.startTime);
  return saved.leaves.some((item) => item.startDate <= input.data.endDate && item.endDate >= input.data.startDate);
}
