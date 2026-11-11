import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { EmailService } from './email.service';

jest.mock('nodemailer');

describe('EmailService', () => {
  const sendMail = jest.fn();
  const createTransport = nodemailer.createTransport as unknown as jest.Mock;

  const build = (env: Record<string, string | undefined>) =>
    new EmailService({ get: (key: string) => env[key] } as unknown as ConfigService);

  beforeEach(() => {
    jest.clearAllMocks();
    sendMail.mockResolvedValue({ messageId: 'abc' });
    createTransport.mockReturnValue({ sendMail });
  });

  it('configures the provider from environment variables', async () => {
    const service = build({
      SMTP_HOST: 'sandbox.smtp.mailtrap.io',
      SMTP_PORT: '2525',
      SMTP_USER: 'user',
      SMTP_PASS: 'secret',
      EMAIL_FROM: 'MedConnect <no-reply@example.com>',
    });
    await service.sendEmail({ to: 'a@b.ro', subject: 'Test', text: 'Salut' });

    expect(createTransport).toHaveBeenCalledWith({
      host: 'sandbox.smtp.mailtrap.io',
      port: 2525,
      secure: false,
      auth: { user: 'user', pass: 'secret' },
    });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'MedConnect <no-reply@example.com>', to: 'a@b.ro', subject: 'Test', text: 'Salut' }),
    );
  });

  it('falls back to local Inbucket defaults without auth', async () => {
    await build({}).sendEmail({ to: 'a@b.ro', subject: 'Test', text: 'x' });
    expect(createTransport).toHaveBeenCalledWith({ host: 'localhost', port: 2500, secure: false, auth: undefined });
  });

  it('reuses a single transporter across sends', async () => {
    const service = build({});
    await service.sendEmail({ to: 'a@b.ro', subject: '1', text: 'x' });
    await service.sendEmail({ to: 'a@b.ro', subject: '2', text: 'x' });
    expect(createTransport).toHaveBeenCalledTimes(1);
  });

  it('propagates provider errors to the caller', async () => {
    sendMail.mockRejectedValue(new Error('SMTP down'));
    await expect(build({}).sendEmail({ to: 'a@b.ro', subject: 'x', text: 'x' })).rejects.toThrow('SMTP down');
  });

  it('builds the appointment confirmation on top of sendEmail', async () => {
    await build({}).sendAppointmentConfirmation('p@x.ro', {
      patientName: 'Ioan',
      doctorName: 'Dr. Popescu',
      date: '2026-11-20',
      time: '10:00',
      type: 'ONLINE',
      videoUrl: 'https://meet.example/room',
    });
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe('p@x.ro');
    expect(mail.text).toContain('Dr. Popescu');
    expect(mail.text).toContain('https://meet.example/room');
  });
});
