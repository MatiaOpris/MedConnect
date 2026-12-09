import { BadRequestException } from '@nestjs/common';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';
import type { MedicalRecordsService } from '../medical-records/medical-records.service';

describe('UsersController profile update', () => {
  const updateContactInfo = jest.fn();
  const getForViewer = jest.fn();
  const updateOwn = jest.fn();
  const controller = new UsersController(
    { updateContactInfo } as unknown as UsersService,
    { getForViewer, updateOwn } as unknown as MedicalRecordsService,
  );

  beforeEach(() => {
    updateContactInfo.mockReset();
    getForViewer.mockReset();
    updateOwn.mockReset();
  });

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

  describe('medical record', () => {
    it('GET delegates with the signed-in user id', async () => {
      getForViewer.mockResolvedValue({ patientId: 'signed-in-user' });
      await controller.getMedicalRecord('signed-in-user');
      expect(getForViewer).toHaveBeenCalledWith({ id: 'signed-in-user', role: 'PATIENT' }, 'signed-in-user');
    });

    it('PUT passes the normalized body to the service for the signed-in user', async () => {
      await controller.updateMedicalRecord('signed-in-user', {
        allergies: [' Polen ', 'Polen'],
        chronicConditions: [],
        currentMedications: ['Noliprel'],
      });
      expect(updateOwn).toHaveBeenCalledWith('signed-in-user', {
        allergies: ['Polen'],
        chronicConditions: [],
        currentMedications: ['Noliprel'],
      });
    });

    it.each([
      {},
      { allergies: [], chronicConditions: [] },
      { allergies: [' '], chronicConditions: [], currentMedications: [] },
      { allergies: [], chronicConditions: [], currentMedications: [], role: 'ADMIN' },
      { allergies: 'Polen', chronicConditions: [], currentMedications: [] },
    ])('PUT rejects invalid body %j without calling the service', async (body) => {
      await expect(controller.updateMedicalRecord('signed-in-user', body)).rejects.toThrow(BadRequestException);
      expect(updateOwn).not.toHaveBeenCalled();
    });
  });
});
