import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PaymentStatus, ConsultationType, AppointmentStatus } from '@prisma/client';
import Stripe from 'stripe';
import { PrismaService } from '../../database/prisma.service';
import { AppointmentNotificationsService } from '../notifications/appointment-notifications.service';

@Injectable()
export class PaymentsService {
  private readonly stripe: Stripe | null;

  constructor(private readonly prisma: PrismaService, @Optional() private readonly notifications?: AppointmentNotificationsService) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (key && !key.startsWith('sk_test_')) throw new Error('Stripe must use a test secret key.');
    this.stripe = key ? new Stripe(key) : null;
  }

  private get client(): Stripe {
    if (!this.stripe) throw new BadRequestException('Test payments are not configured.');
    return this.stripe;
  }

  async createSetupIntent(patientId: string) {
    const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
    if (!publishableKey?.startsWith('pk_test_')) throw new BadRequestException('Test payments are not configured.');
    const user = await this.prisma.user.findUnique({ where: { id: patientId } });
    if (!user) throw new NotFoundException('Patient not found.');
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      const customer = await this.client.customers.create({ email: user.email, name: `${user.firstName} ${user.lastName}`, metadata: { medconnectUserId: user.id } }, { idempotencyKey: `medconnect-customer-${user.id}` });
      customerId = customer.id;
      await this.prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
    }
    const setupIntent = await this.client.setupIntents.create({ customer: customerId, usage: 'off_session', automatic_payment_methods: { enabled: true }, metadata: { medconnectUserId: user.id } });
    if (!setupIntent.client_secret) throw new BadRequestException('Test payment setup could not be completed.');
    return { setupIntentId: setupIntent.id, clientSecret: setupIntent.client_secret, publishableKey };
  }

  async verifySetupIntent(patientId: string, setupIntentId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: patientId } });
    const setupIntent = await this.client.setupIntents.retrieve(setupIntentId);
    if (!user?.stripeCustomerId || setupIntent.status !== 'succeeded' || setupIntent.customer !== user.stripeCustomerId || !setupIntent.payment_method) {
      throw new BadRequestException('Payment method setup could not be verified.');
    }
    const paymentMethodId = String(setupIntent.payment_method);
    const method = await this.client.paymentMethods.retrieve(paymentMethodId);
    return { setupIntentId: setupIntent.id, paymentMethodId, cardBrand: method.card?.brand ?? null, cardLast4: method.card?.last4 ?? null };
  }

  async chargeApprovedAppointment(appointmentId: string, exposeAction = false, reuseAttempt = false) {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId }, include: { patient: true } });
    if (!appt || appt.type !== ConsultationType.ONLINE || !appt.doctorApprovedAt) throw new ConflictException('Appointment is not approved for online payment.');
    if (appt.status === AppointmentStatus.CANCELLED || appt.status === AppointmentStatus.REJECTED) return this.safeAppointment(appt);
    if (appt.paymentStatus === PaymentStatus.PAID) return this.safeAppointment(appt);
    const oldIntent = appt.stripePaymentIntentId ? await this.client.paymentIntents.retrieve(appt.stripePaymentIntentId) : null;
    if (oldIntent?.status === 'requires_action') return { ...this.safeAppointment(appt), paymentStatus: PaymentStatus.REQUIRES_ACTION, ...(exposeAction ? { clientSecret: oldIntent.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY } : {}) };
    if (oldIntent && !['canceled', 'requires_payment_method'].includes(oldIntent.status)) return this.safeAppointment(appt);
    const paymentAttempt = reuseAttempt && appt.paymentAttempt > 0 ? appt.paymentAttempt : appt.paymentAttempt + 1;
    if (!reuseAttempt) await this.prisma.appointment.update({ where: { id: appt.id }, data: { paymentAttempt, paymentStatus: PaymentStatus.PROCESSING } });
    try {
      const intent = await this.client.paymentIntents.create({
        amount: Math.round(Number(appt.price) * 100), currency: 'ron', customer: appt.patient.stripeCustomerId!,
        payment_method: appt.stripePaymentMethodId!, confirm: true, off_session: true,
        metadata: { medconnectAppointmentId: appt.id, medconnectPaymentAttempt: String(paymentAttempt), medconnectTestPayment: 'true' },
        description: `MedConnect test appointment ${appt.id}`,
      }, { idempotencyKey: `medconnect-appointment-${appt.id}-attempt-${paymentAttempt}` });
      const finalStatus = intent.status === 'succeeded' ? PaymentStatus.PAID
        : intent.status === 'requires_action' ? PaymentStatus.REQUIRES_ACTION
          : intent.status === 'requires_payment_method' ? PaymentStatus.PAYMENT_FAILED
            : PaymentStatus.PROCESSING;
      const saved = await this.prisma.appointment.updateMany({ where: { id: appt.id, status: AppointmentStatus.PENDING, doctorApprovedAt: { not: null }, paymentStatus: PaymentStatus.PROCESSING, paymentAttempt }, data: { stripePaymentIntentId: intent.id, paymentStatus: finalStatus, ...(finalStatus === PaymentStatus.PAID ? { status: AppointmentStatus.CONFIRMED } : {}), paymentUpdatedAt: new Date() } });
      const current = await this.prisma.appointment.findUnique({ where: { id: appt.id } });
      if (!saved.count && current?.status === AppointmentStatus.CANCELLED) return this.cancelUnsettledPayment(appt.id, intent.id);
      return { ...(current ? this.safeAppointment(current) : null), ...(exposeAction && intent.status === 'requires_action' ? { clientSecret: intent.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY } : {}) };
    } catch (error) {
      const e = error as Stripe.errors.StripeError;
      const intent = (e as Stripe.errors.StripeCardError).payment_intent;
      if (intent && typeof intent !== 'string') {
        const finalStatus = intent.status === 'succeeded' ? PaymentStatus.PAID
          : intent.status === 'requires_action' ? PaymentStatus.REQUIRES_ACTION
            : intent.status === 'requires_payment_method' ? PaymentStatus.PAYMENT_FAILED
              : PaymentStatus.PROCESSING;
        const saved = await this.prisma.appointment.updateMany({ where: { id: appt.id, status: AppointmentStatus.PENDING, doctorApprovedAt: { not: null }, paymentStatus: PaymentStatus.PROCESSING, paymentAttempt }, data: { stripePaymentIntentId: intent.id, paymentStatus: finalStatus, ...(finalStatus === PaymentStatus.PAID ? { status: AppointmentStatus.CONFIRMED } : {}), paymentUpdatedAt: new Date() } });
        const current = await this.prisma.appointment.findUnique({ where: { id: appt.id } });
        if (!saved.count && current?.status === AppointmentStatus.CANCELLED) return this.cancelUnsettledPayment(appt.id, intent.id);
        return { ...(current ? this.safeAppointment(current) : null), ...(exposeAction && intent.status === 'requires_action' ? { clientSecret: intent.client_secret, publishableKey: process.env.STRIPE_PUBLISHABLE_KEY } : {}) };
      }
      await this.prisma.appointment.updateMany({ where: { id: appt.id, paymentStatus: PaymentStatus.PROCESSING, paymentAttempt }, data: { paymentStatus: PaymentStatus.PROCESSING, paymentUpdatedAt: new Date() } });
      const current = await this.prisma.appointment.findUnique({ where: { id: appt.id } });
      return current ? this.safeAppointment(current) : null;
    }
  }

  async retry(patientId: string, appointmentId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw new NotFoundException('Appointment not found.');
    if (appt.patientId !== patientId) throw new ForbiddenException('You can only retry your own payments.');
    if (appt.status !== AppointmentStatus.PENDING || !appt.doctorApprovedAt || appt.paymentStatus === PaymentStatus.PAID) throw new ConflictException('This appointment is not ready for payment retry.');
    if (appt.paymentStatus === PaymentStatus.PROCESSING) {
      if (!appt.stripePaymentIntentId) return this.chargeApprovedAppointment(appt.id, true, true);
      return this.safeAppointment(appt);
    }
    if (appt.paymentStatus !== PaymentStatus.PAYMENT_FAILED && appt.paymentStatus !== PaymentStatus.REQUIRES_ACTION) throw new ConflictException('This appointment is not ready for payment retry.');
    if (!appt.stripePaymentMethodId) throw new BadRequestException('No payment method is available.');
    return this.chargeApprovedAppointment(appt.id, true);
  }

  async replacePaymentMethod(patientId: string, appointmentId: string, setupIntentId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt) throw new NotFoundException('Appointment not found.');
    if (appt.patientId !== patientId) throw new ForbiddenException('You can only change your own payment method.');
    if (appt.type !== ConsultationType.ONLINE || appt.status !== AppointmentStatus.PENDING || !appt.doctorApprovedAt) throw new ConflictException('This appointment is not ready for a payment method update.');
    const method = await this.verifySetupIntent(patientId, setupIntentId);
    return this.safeAppointment(await this.prisma.appointment.update({ where: { id: appt.id }, data: { stripeSetupIntentId: method.setupIntentId, stripePaymentMethodId: method.paymentMethodId, paymentCardBrand: method.cardBrand, paymentCardLast4: method.cardLast4, paymentStatus: PaymentStatus.PAYMENT_FAILED, paymentUpdatedAt: new Date() } }));
  }

  async createRefund(appointmentId: string) {
    let appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    if (!appt || appt.paymentStatus === PaymentStatus.REFUNDED || appt.paymentStatus === PaymentStatus.NOT_CHARGED) return appt ? this.safeAppointment(appt) : null;
    if (appt.paymentStatus === PaymentStatus.REFUND_PENDING && appt.stripeRefundId) return this.safeAppointment(appt);
    if (appt.paymentStatus === PaymentStatus.PAID) {
      if (!appt.stripePaymentIntentId) throw new ConflictException('Only a paid appointment can be refunded.');
      const claimed = await this.prisma.appointment.updateMany({ where: { id: appt.id, paymentStatus: PaymentStatus.PAID }, data: { paymentStatus: PaymentStatus.REFUND_PENDING, paymentUpdatedAt: new Date() } });
      if (!claimed.count) {
        appt = await this.prisma.appointment.findUnique({ where: { id: appt.id } });
        if (!appt || appt.paymentStatus !== PaymentStatus.REFUND_PENDING || appt.stripeRefundId) return appt ? this.safeAppointment(appt) : null;
      } else appt = { ...appt, paymentStatus: PaymentStatus.REFUND_PENDING };
    }
    if (appt.paymentStatus !== PaymentStatus.REFUND_PENDING || !appt.stripePaymentIntentId) throw new ConflictException('Only a paid appointment can be refunded.');
    const refund = await this.client.refunds.create({ payment_intent: appt.stripePaymentIntentId, metadata: { medconnectAppointmentId: appt.id } }, { idempotencyKey: `medconnect-refund-${appt.id}` });
    const refundStatus = refund.status === 'succeeded' ? PaymentStatus.REFUNDED
      : refund.status === 'failed' || refund.status === 'canceled' ? PaymentStatus.REFUND_FAILED
        : PaymentStatus.REFUND_PENDING;
    await this.prisma.appointment.updateMany({ where: { id: appt.id, paymentStatus: PaymentStatus.REFUND_PENDING }, data: { stripeRefundId: refund.id, paymentStatus: refundStatus, paymentUpdatedAt: new Date() } });
    const updated = await this.prisma.appointment.findUnique({ where: { id: appt.id } });
    return updated ? this.safeAppointment(updated) : null;
  }

  async cancelUnsettledPayment(appointmentId: string, paymentIntentId?: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId } });
    const intentId = paymentIntentId ?? appt?.stripePaymentIntentId;
    if (!appt || !intentId) return appt ? this.safeAppointment(appt) : null;
    const intent = await this.client.paymentIntents.retrieve(intentId);
    if (intent.status === 'succeeded') {
      await this.prisma.appointment.update({ where: { id: appt.id }, data: { stripePaymentIntentId: intent.id, paymentStatus: PaymentStatus.PAID, paymentUpdatedAt: new Date() } });
      return this.createRefund(appt.id);
    }
    if (['requires_action', 'requires_payment_method', 'requires_confirmation', 'requires_capture'].includes(intent.status)) {
      await this.client.paymentIntents.cancel(intent.id, {}, { idempotencyKey: `medconnect-cancel-${appt.id}-${intent.id}` });
      return this.safeAppointment(await this.prisma.appointment.update({ where: { id: appt.id }, data: { stripePaymentIntentId: intent.id, paymentStatus: PaymentStatus.NOT_CHARGED, paymentUpdatedAt: new Date() } }));
    }
    if (intent.status === 'canceled') return this.safeAppointment(await this.prisma.appointment.update({ where: { id: appt.id }, data: { stripePaymentIntentId: intent.id, paymentStatus: PaymentStatus.NOT_CHARGED, paymentUpdatedAt: new Date() } }));
    return this.safeAppointment(appt);
  }

  async markClinicPaid(doctorUserId: string, appointmentId: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: true } });
    if (!appt) throw new NotFoundException('Appointment not found.');
    if (appt.doctor.userId !== doctorUserId) throw new ForbiddenException('You can only update your own appointments.');
    if (appt.type !== ConsultationType.IN_PERSON || appt.paymentStatus !== PaymentStatus.PAYMENT_DUE_AT_CLINIC || appt.status !== AppointmentStatus.CONFIRMED) throw new ConflictException('This appointment is not due for clinic payment.');
    return this.safeAppointment(await this.prisma.appointment.update({ where: { id: appt.id }, data: { paymentStatus: PaymentStatus.PAID, paymentMarkedPaidBy: doctorUserId, paymentMarkedPaidAt: new Date(), paymentUpdatedAt: new Date() } }));
  }

  private safeAppointment<T extends { stripePaymentMethodId?: unknown; stripeSetupIntentId?: unknown; stripeRefundId?: unknown }>(appointment: T) {
    const { stripePaymentMethodId: _paymentMethod, stripeSetupIntentId: _setupIntent, stripeRefundId: _refund, ...safe } = appointment;
    return safe;
  }

  async handleWebhook(rawBody: Buffer, signature: string) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new BadRequestException('Webhook is not configured.');
    let event: Stripe.Event;
    try { event = this.client.webhooks.constructEvent(rawBody, signature, secret); }
    catch { throw new BadRequestException('Invalid Stripe signature.'); }
    if (event.livemode) throw new BadRequestException('Live Stripe events are not accepted.');
    let confirmedAppointmentId: string | null = null;
    try {
      await this.prisma.$transaction(async (tx) => {
        // Event insertion and state transition commit together, so a crash cannot consume an event without applying it.
        await tx.stripeWebhookEvent.create({ data: { id: event.id, type: event.type } });
        if (event.type === 'payment_intent.succeeded' || event.type === 'payment_intent.payment_failed' || event.type === 'payment_intent.requires_action') {
          const intent = event.data.object as Stripe.PaymentIntent;
          const appointmentId = intent.metadata.medconnectAppointmentId;
          if (appointmentId) {
            const appt = await tx.appointment.findUnique({ where: { id: appointmentId } });
            const eventAttempt = Number(intent.metadata.medconnectPaymentAttempt || 0);
            if (appt && appt.type === ConsultationType.ONLINE && appt.doctorApprovedAt && appt.status === AppointmentStatus.PENDING && eventAttempt === appt.paymentAttempt && (!appt.stripePaymentIntentId || appt.stripePaymentIntentId === intent.id)) {
              const state = event.type === 'payment_intent.succeeded' ? PaymentStatus.PAID : event.type === 'payment_intent.requires_action' ? PaymentStatus.REQUIRES_ACTION : PaymentStatus.PAYMENT_FAILED;
              const applied = await tx.appointment.updateMany({ where: { id: appt.id, status: AppointmentStatus.PENDING, doctorApprovedAt: { not: null }, paymentAttempt: eventAttempt, OR: [{ stripePaymentIntentId: null }, { stripePaymentIntentId: intent.id }] }, data: { stripePaymentIntentId: intent.id, paymentStatus: state, ...(state === PaymentStatus.PAID ? { status: AppointmentStatus.CONFIRMED } : {}), paymentUpdatedAt: new Date() } });
              if (applied.count && state === PaymentStatus.PAID) confirmedAppointmentId = appt.id;
            }
          }
        }
        if (event.type === 'refund.updated') {
          const refund = event.data.object as Stripe.Refund;
          const appointmentId = refund.metadata?.medconnectAppointmentId;
          if (appointmentId) await tx.appointment.updateMany({ where: { id: appointmentId, paymentStatus: PaymentStatus.REFUND_PENDING }, data: { paymentStatus: refund.status === 'succeeded' ? PaymentStatus.REFUNDED : refund.status === 'failed' ? PaymentStatus.REFUND_FAILED : PaymentStatus.REFUND_PENDING, paymentUpdatedAt: new Date() } });
        }
      });
    } catch (error) {
      if (typeof error === 'object' && error && 'code' in error && error.code === 'P2002') return { received: true };
      throw error;
    }
    if (confirmedAppointmentId && this.notifications) await this.notifications.notifyConfirmed(confirmedAppointmentId);
    return { received: true };
  }

  async verifyBookingMethod(patientId: string, setupIntentId: string) {
    return this.verifySetupIntent(patientId, setupIntentId);
  }
}
