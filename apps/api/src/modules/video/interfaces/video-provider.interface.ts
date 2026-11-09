import { VideoRoomCredentials } from '@medconnect/shared';

export interface VideoProvider {
  createRoom(roomName: string): Promise<VideoRoomCredentials>;
  deleteRoom(roomName: string): Promise<void>;
}
