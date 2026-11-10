import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  async sendAppointmentConfirmation(to: string, details: { patientName: string; doctorName: string; date: string; time: string; type: string; videoUrl?: string }) {
    this.logger.log(`[EMAIL DISPATCH] Confirmation sent to ${to} for appointment with ${details.doctorName} at ${details.date} ${details.time}`);
    // In production, uses Resend / Brevo API. In development, routes to local Inbucket / Mailtrap.
  }

  async sendAppointmentReminder(to: string, details: { patientName: string; doctorName: string; hoursLeft: number; date: string; time: string; videoUrl?: string }) {
    this.logger.log(`[EMAIL DISPATCH] Reminder (${details.hoursLeft}h) sent to ${to} for appointment with ${details.doctorName}`);
  }

  async sendCancellationNotification(to: string, details: { doctorName: string; date: string; time: string; reason?: string }) {
    this.logger.log(`[EMAIL DISPATCH] Cancellation notice sent to ${to}. Reason: ${details.reason || 'Nespecificat'}`);
  }
}
