import Stripe from 'stripe';
import { AppointmentStatus, ConsultationType, PaymentStatus } from '@prisma/client';
import { ForbiddenException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PrismaService } from '../../database/prisma.service';

describe('PaymentsService (Stripe test mode)', () => {
  const appointment = {
    id: 'appointment-1', patientId: 'patient-1', doctorId: 'doctor-profile-1',
    type: ConsultationType.ONLINE, status: AppointmentStatus.PENDING,
    paymentStatus: PaymentStatus.AWAITING_APPROVAL, price: '125.50', paymentAttempt: 1,
    doctorApprovedAt: new Date(), stripePaymentIntentId: null,
    stripePaymentMethodId: 'pm_test_1', patient: { stripeCustomerId: 'cus_test_1' },
  };
  let prisma: any;
  let service: PaymentsService;
  let stripe: any;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_unit_only';
    process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_unit_only';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_unit_only';
    prisma = {
      appointment: { findUnique: jest.fn().mockResolvedValue(appointment), update: jest.fn().mockResolvedValue(appointment), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      user: { findUnique: jest.fn() },
      stripeWebhookEvent: { create: jest.fn() },
      $transaction: jest.fn((work) => work(prisma)),
    };
    service = new PaymentsService(prisma as PrismaService);
    stripe = {
      customers: { create: jest.fn() },
      setupIntents: { create: jest.fn(), retrieve: jest.fn() },
      paymentMethods: { retrieve: jest.fn() },
      paymentIntents: { create: jest.fn(), retrieve: jest.fn() },
      refunds: { create: jest.fn() },
      webhooks: { constructEvent: jest.fn() },
    };
    Object.defineProperty(service, 'stripe', { value: stripe });
  });

  afterEach(() => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PUBLISHABLE_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  it('charges only the stored appointment price in RON with an appointment-attempt idempotency key', async () => {
    stripe.paymentIntents.create.mockResolvedValue({ id: 'pi_test_1', status: 'succeeded', client_secret: 'secret' });

    await service.chargeApprovedAppointment('appointment-1');

    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(expect.objectContaining({
      amount: 12550,
      currency: 'ron',
      customer: 'cus_test_1',
      payment_method: 'pm_test_1',
      off_session: true,
      metadata: expect.objectContaining({ medconnectAppointmentId: 'appointment-1', medconnectTestPayment: 'true' }),
    }), { idempotencyKey: 'medconnect-appointment-appointment-1-attempt-2' });
  });

  it('rejects webhook signatures before touching payment state', async () => {
    stripe.webhooks.constructEvent.mockImplementation(() => { throw new Error('bad signature'); });

    await expect(service.handleWebhook(Buffer.from('{}'), 'bad')).rejects.toThrow('Invalid Stripe signature.');
    expect(prisma.stripeWebhookEvent.create).not.toHaveBeenCalled();
  });

  it('rejects a correctly signed event from Stripe live mode', async () => {
    stripe.webhooks.constructEvent.mockReturnValue({ id: 'evt_live', type: 'payment_intent.succeeded', livemode: true } as unknown as Stripe.Event);

    await expect(service.handleWebhook(Buffer.from('payload'), 'valid-test-signature')).rejects.toThrow('Live Stripe events are not accepted.');
    expect(prisma.stripeWebhookEvent.create).not.toHaveBeenCalled();
  });

  it('enforces patient ownership before a payment retry', async () => {
    await expect(service.retry('another-patient', 'appointment-1')).rejects.toThrow(ForbiddenException);
    expect(stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it('applies a verified success event and persists it atomically for replay safety', async () => {
    stripe.webhooks.constructEvent.mockReturnValue({
      id: 'evt_test_1', type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_1', metadata: { medconnectAppointmentId: 'appointment-1', medconnectPaymentAttempt: '1' } } },
    } as unknown as Stripe.Event);

    await expect(service.handleWebhook(Buffer.from('payload'), 'sig')).resolves.toEqual({ received: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.stripeWebhookEvent.create).toHaveBeenCalledWith({ data: { id: 'evt_test_1', type: 'payment_intent.succeeded' } });
    expect(prisma.appointment.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'appointment-1', status: AppointmentStatus.PENDING }),
      data: expect.objectContaining({ status: AppointmentStatus.CONFIRMED, paymentStatus: PaymentStatus.PAID }),
    }));
  });

  it('requests a full refund idempotently and leaves it pending until a signed refund webhook', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ ...appointment, paymentStatus: PaymentStatus.PAID, stripePaymentIntentId: 'pi_test_1' });
    stripe.refunds.create.mockResolvedValue({ id: 're_test_1', status: 'succeeded' });

    await service.createRefund('appointment-1');

    expect(stripe.refunds.create).toHaveBeenCalledWith(expect.objectContaining({ payment_intent: 'pi_test_1' }), { idempotencyKey: 'medconnect-refund-appointment-1' });
    expect(prisma.appointment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ paymentStatus: PaymentStatus.REFUND_PENDING }) }));
    expect(prisma.appointment.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ stripeRefundId: 're_test_1' }) }));
  });
});
