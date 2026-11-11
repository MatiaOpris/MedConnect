export const VIDEO_PROVIDER = Symbol('VIDEO_PROVIDER');

export interface VideoProvider {
  createRoom(opts?: { name?: string; expiresInSeconds?: number }): Promise<{
    roomName: string;
    roomUrl: string;
    expiresAt: Date;
  }>;
  getRoom(roomName: string): Promise<{ roomName: string; roomUrl: string } | null>;
  createJoinToken(opts: {
    roomName: string;
    userName: string;
    isOwner?: boolean;
    expiresInSeconds?: number;
  }): Promise<{ token: string }>;
}
