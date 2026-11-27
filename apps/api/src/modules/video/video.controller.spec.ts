import { ForbiddenException } from '@nestjs/common';
import { VideoController } from './video.controller';
import { VideoService } from './video.service';

describe('VideoController token route', () => {
  const createJoinToken = jest.fn();
  const controller = new VideoController({ createJoinToken } as unknown as VideoService);

  beforeEach(() => createJoinToken.mockReset());

  it.each(['medconnect-abc', 'MedConnect-abc'])('refuses appointment room %s', async (roomName) => {
    await expect(controller.createToken(roomName, { userName: 'Ana' })).rejects.toThrow(ForbiddenException);
    expect(createJoinToken).not.toHaveBeenCalled();
  });

  it('still issues a token for an ad-hoc room', async () => {
    createJoinToken.mockResolvedValue({ roomName: 'room-1', roomUrl: 'https://medconnect.daily.co/room-1', token: 'tok' });
    await controller.createToken('room-1', { userName: 'Ana' });
    expect(createJoinToken).toHaveBeenCalledWith('room-1', 'Ana');
  });
});
