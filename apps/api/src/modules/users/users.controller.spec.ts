import { BadRequestException } from '@nestjs/common';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

describe('UsersController profile update', () => {
  const updateContactInfo = jest.fn();
  const controller = new UsersController({ updateContactInfo } as unknown as UsersService);

  beforeEach(() => updateContactInfo.mockReset());

  it('passes normalized contact details to the service for the authenticated user', async () => {
    await controller.updateProfile('signed-in-user', { firstName: ' Ana ', phoneNumber: ' ' });
    expect(updateContactInfo).toHaveBeenCalledWith('signed-in-user', { firstName: 'Ana', phoneNumber: null });
  });

  it.each([{ firstName: ' ' }, { phoneNumber: 'invalid' }, { role: 'ADMIN' }])(
    'rejects invalid or unsupported fields in %j',
    async (body) => {
      await expect(controller.updateProfile('signed-in-user', body)).rejects.toThrow(BadRequestException);
      expect(updateContactInfo).not.toHaveBeenCalled();
    },
  );
});
