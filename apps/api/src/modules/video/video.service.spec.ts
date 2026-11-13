import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { VideoProvider } from './interfaces/video-provider.interface';
import { VideoService } from './video.service';
import { VideoController } from './video.controller';

describe('VideoService', () => {
  let service: VideoService;
  let provider: jest.Mocked<VideoProvider>;

  beforeEach(() => {
    provider = {
      createRoom: jest.fn(),
      getRoom: jest.fn(),
      createJoinToken: jest.fn(),
    };
    service = new VideoService(provider);
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns a room response with an ISO expiry', async () => {
    const expiresAt = new Date('2026-11-10T20:00:00.000Z');
    provider.createRoom.mockResolvedValue({
      roomName: 'mc-room',
      roomUrl: 'https://medconnect.daily.co/mc-room',
      expiresAt,
    });

    await expect(service.createRoom()).resolves.toEqual({
      roomName: 'mc-room',
      roomUrl: 'https://medconnect.daily.co/mc-room',
      expiresAt: expiresAt.toISOString(),
    });
    expect(provider.createRoom).toHaveBeenCalledWith(undefined);
  });

  it('returns a token only after confirming the room exists', async () => {
    provider.getRoom.mockResolvedValue({ roomName: 'mc-room', roomUrl: 'https://medconnect.daily.co/mc-room' });
    provider.createJoinToken.mockResolvedValue({ token: 'meeting-token' });

    await expect(service.createJoinToken('mc-room', 'Ana Popescu')).resolves.toEqual({
      roomName: 'mc-room',
      roomUrl: 'https://medconnect.daily.co/mc-room',
      token: 'meeting-token',
    });
    expect(provider.createJoinToken).toHaveBeenCalledWith({ roomName: 'mc-room', userName: 'Ana Popescu' });
  });

  it('returns 404 and does not issue a token for a missing room', async () => {
    provider.getRoom.mockResolvedValue(null);

    await expect(service.createJoinToken('missing-room', 'Ana Popescu')).rejects.toBeInstanceOf(NotFoundException);
    expect(provider.createJoinToken).not.toHaveBeenCalled();
  });

  it('recreates an expired appointment room and limits the token to the end of the appointment', async () => {
    const roomName = 'medconnect-appointment';
    const roomUrl = `https://medconnect.daily.co/${roomName}`;
    const now = Date.parse('2026-11-18T08:00:00Z');
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const endsAt = new Date(now + 60_000);
    provider.getRoom.mockResolvedValue(null);
    provider.createRoom.mockResolvedValue({ roomName, roomUrl, expiresAt: endsAt });
    provider.createJoinToken.mockResolvedValue({ token: 'meeting-token' });
    await expect(service.createJoinToken(roomName, 'Ana Popescu', endsAt)).resolves.toEqual({ roomName, roomUrl, token: 'meeting-token' });
    expect(provider.createRoom).toHaveBeenCalledWith({ name: roomName, expiresInSeconds: 60 });
    const expires = provider.createJoinToken.mock.calls[0][0].expiresInSeconds;
    expect(expires).toBeGreaterThan(0);
    expect(expires).toBeLessThanOrEqual(60);
  });

  it('rejects issuing appointment tokens from the public demo route', async () => {
    const controller = new VideoController(service);
    await expect(controller.createToken('medconnect-appointment', { userName: 'Ana Popescu' })).rejects.toThrow(ForbiddenException);
    expect(provider.createJoinToken).not.toHaveBeenCalled();
  });
});
