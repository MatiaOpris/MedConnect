import { NotFoundException } from '@nestjs/common';
import { VideoProvider } from './interfaces/video-provider.interface';
import { VideoService } from './video.service';
import { describe, beforeEach, it } from 'node:test';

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
});
