import { BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';
import { AUTH_COOKIE_NAME, authCookieBaseOptions } from '../auth/auth.cookie';

describe('AccountController', () => {
  const service = { exportData: jest.fn(), deleteAccount: jest.fn() };
  const controller = new AccountController(service as unknown as AccountService);
  const res = { setHeader: jest.fn(), clearCookie: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('export: JSON descărcabil cu Content-Disposition attachment', async () => {
    service.exportData.mockResolvedValue({ exportedAt: 'x' });

    const result = await controller.exportData('u1', res as unknown as Response);

    expect(result).toEqual({ exportedAt: 'x' });
    expect(service.exportData).toHaveBeenCalledWith('u1', expect.any(Date));
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      expect.stringMatching(/^attachment; filename="medconnect-export-\d{4}-\d{2}-\d{2}\.json"$/),
    );
  });

  it('ștergere: validează parola, apelează serviciul și șterge cookie-ul de autentificare', async () => {
    service.deleteAccount.mockResolvedValue({ message: 'ok', cancelledAppointments: 0 });

    const result = await controller.deleteAccount('u1', { password: 'Parola123' }, res as unknown as Response);

    expect(service.deleteAccount).toHaveBeenCalledWith('u1', 'Parola123');
    expect(res.clearCookie).toHaveBeenCalledWith(AUTH_COOKIE_NAME, authCookieBaseOptions());
    expect(result).toEqual({ message: 'ok', cancelledAppointments: 0 });
  });

  it.each([undefined, {}, { password: '' }, { password: 123 }])(
    'ștergere: 400 fără parolă validă (%p), cookie-ul rămâne',
    async (body) => {
      await expect(
        controller.deleteAccount('u1', body, res as unknown as Response),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(service.deleteAccount).not.toHaveBeenCalled();
      expect(res.clearCookie).not.toHaveBeenCalled();
    },
  );

  it('ștergere: cookie-ul nu se șterge dacă serviciul refuză', async () => {
    service.deleteAccount.mockRejectedValue(new Error('refuz'));
    await expect(
      controller.deleteAccount('u1', { password: 'x' }, res as unknown as Response),
    ).rejects.toThrow('refuz');
    expect(res.clearCookie).not.toHaveBeenCalled();
  });
});
