export const APPOINTMENT_ROOM_PREFIX = 'medconnect-';

export function getAppointmentVideoRoomName(roomUrl: string | null): string | null {
  if (!roomUrl) return null;
  try {
    const url = new URL(roomUrl);
    const roomName = url.pathname.match(/^\/([A-Za-z0-9_-]+)\/?$/)?.[1];
    if (url.protocol === 'https:' && url.hostname.endsWith('.daily.co') && roomName?.startsWith(APPOINTMENT_ROOM_PREFIX)) {
      return roomName;
    }
  } catch {
    // The appointment may have no usable room yet.
  }
  return null;
}
