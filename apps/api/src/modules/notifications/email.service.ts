import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EOL } from 'os';
import { createTransport, Transporter } from 'nodemailer';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
}

// Generic email service. Everything comes from the env variables (SMTP_HOST, SMTP_PORT,
// SMTP_USER, SMTP_PASS, SMTP_SECURE, EMAIL_FROM), so locally it sends to Inbucket,
// in dev to Mailtrap and in production to Resend/Brevo, without changing the code.
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter?: Transporter;

  constructor(private readonly config: ConfigService) {}

  // Throws if the provider fails, the caller decides if that is a problem or not
  async sendEmail(options: SendEmailOptions): Promise<void> {
    const from = this.config.get<string>('EMAIL_FROM') ?? 'MedConnect <noreply@medconnect.local>';
    const info = await this.getTransporter().sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
    this.logger.log(`Email "${options.subject}" sent to ${[options.to].flat().join(', ')} (id: ${info.messageId})`);
  }

  async sendAppointmentConfirmation(
    to: string,
    details: { patientName: string; doctorName: string; date: string; time: string; type: string; videoUrl?: string },
  ) {
    const lines = [
      `Hello ${details.patientName},`,
      '',
      `Your appointment with ${details.doctorName} was confirmed.`,
      `Date: ${details.date} at ${details.time} (${details.type}).`,
    ];
    if (details.videoUrl) lines.push(`Video link: ${details.videoUrl}`);
    await this.sendEmail({ to, subject: 'Appointment confirmed - MedConnect', text: lines.join(EOL) });
  }

  async sendAppointmentReminder(
    to: string,
    details: { patientName: string; doctorName: string; hoursLeft: number; date: string; time: string; videoUrl?: string },
  ) {
    const lines = [
      `Hello ${details.patientName},`,
      '',
      `Reminder: you have an appointment with ${details.doctorName} in ${details.hoursLeft}h (${details.date} at ${details.time}).`,
    ];
    if (details.videoUrl) lines.push(`Video link: ${details.videoUrl}`);
    await this.sendEmail({ to, subject: `Appointment reminder (${details.hoursLeft}h) - MedConnect`, text: lines.join(EOL) });
  }

  async sendCancellationNotification(to: string, details: { doctorName: string; date: string; time: string; reason?: string }) {
    const text = [
      `Your appointment with ${details.doctorName} (${details.date} at ${details.time}) was cancelled.`,
      `Reason: ${details.reason || 'not specified'}`,
    ].join(EOL);
    await this.sendEmail({ to, subject: 'Appointment cancelled - MedConnect', text });
  }

  async sendDoctorAppointmentChangeNotification(
    to: string,
    details: {
      patientName: string;
      doctorName: string;
      change: 'cancelled' | 'rejected' | 'rescheduled';
      date: string;
      time: string;
      newDate?: string;
      newTime?: string;
      reason?: string;
      type: string;
      videoUrl?: string;
    },
  ) {
    const lines = [
      `Bună, ${details.patientName}!`,
      '',
      details.change === 'cancelled'
        ? `Medicul ${details.doctorName} a anulat programarea dumneavoastră.`
        : details.change === 'rejected'
          ? `Medicul ${details.doctorName} a refuzat cererea dumneavoastră de programare.`
          : `Medicul ${details.doctorName} a modificat programarea dumneavoastră.`,
      `Data inițială: ${details.date}, ora ${details.time}.`,
    ];
    if (details.change === 'rescheduled' && details.newDate && details.newTime) {
      lines.push(`Noua dată: ${details.newDate}, ora ${details.newTime}.`);
    }
    lines.push(`Tipul consultației: ${details.type}.`);
    if (details.reason) lines.push(`Motiv: ${details.reason}`);
    if (details.change === 'rescheduled' && details.videoUrl) lines.push(`Link videoconsultație: ${details.videoUrl}`);
    lines.push('', 'Pentru detalii, accesați contul MedConnect.');

    const subject = {
      cancelled: 'Programare anulată de medic - MedConnect',
      rejected: 'Cerere de programare refuzată - MedConnect',
      rescheduled: 'Programare modificată de medic - MedConnect',
    }[details.change];
    await this.sendEmail({ to, subject, text: lines.join(EOL) });
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      const user = this.config.get<string>('SMTP_USER');
      const pass = this.config.get<string>('SMTP_PASS');
      const port = Number(this.config.get<string>('SMTP_PORT') ?? 2500);
      this.transporter = createTransport({
        host: this.config.get<string>('SMTP_HOST') ?? 'localhost',
        port,
        secure: this.config.get<string>('SMTP_SECURE') === 'true' || port === 465,
        auth: user ? { user, pass } : undefined,
      });
    }
    return this.transporter;
  }
}
