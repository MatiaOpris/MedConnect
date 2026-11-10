import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  /** Plain-text body (always sent, also used as fallback for clients without HTML). */
  text: string;
  html?: string;
}

/**
 * Reusable email service. The provider is configured entirely from environment variables
 * (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE, EMAIL_FROM), so the same code
 * talks to Inbucket locally, Mailtrap in development and Resend/Brevo SMTP in production.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter?: Transporter;

  constructor(private readonly config: ConfigService) {}

  /** Sends a single email. Throws if the provider rejects it; callers decide whether that is fatal. */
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
      `Bună ${details.patientName},`,
      '',
      `Programarea ta la ${details.doctorName} a fost confirmată.`,
      `Data: ${details.date}, ora ${details.time} (${details.type}).`,
    ];
    if (details.videoUrl) lines.push(`Link videoconsultație: ${details.videoUrl}`);
    await this.sendEmail({ to, subject: 'Programare confirmată - MedConnect', text: lines.join('\n') });
  }

  async sendAppointmentReminder(
    to: string,
    details: { patientName: string; doctorName: string; hoursLeft: number; date: string; time: string; videoUrl?: string },
  ) {
    const lines = [
      `Bună ${details.patientName},`,
      '',
      `Reminder: ai o programare la ${details.doctorName} peste ${details.hoursLeft}h (${details.date}, ora ${details.time}).`,
    ];
    if (details.videoUrl) lines.push(`Link videoconsultație: ${details.videoUrl}`);
    await this.sendEmail({ to, subject: `Reminder programare (${details.hoursLeft}h) - MedConnect`, text: lines.join('\n') });
  }

  async sendCancellationNotification(to: string, details: { doctorName: string; date: string; time: string; reason?: string }) {
    const text = [
      `Programarea ta la ${details.doctorName} (${details.date}, ora ${details.time}) a fost anulată.`,
      `Motiv: ${details.reason || 'Nespecificat'}`,
    ].join('\n');
    await this.sendEmail({ to, subject: 'Programare anulată - MedConnect', text });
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
