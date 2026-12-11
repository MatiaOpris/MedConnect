# MedConnect appointment payments

**Status:** Implemented for Stripe test mode. No live payments are supported.

## Pricing and payment states

The API uses the appointment's server-calculated `price` snapshot and charges in RON. It never accepts a browser amount as a source of truth. Doctor consultation prices remain authoritative, with the existing 150 RON profile fee as fallback.

Online requests require a Stripe Customer and successful SetupIntent configured for future off-session use before they are sent to the doctor. Setup does not charge. Doctor approval is stored independently from appointment status. The API then creates/confirms a PaymentIntent using an appointment-and-attempt idempotency key. Only a verified `payment_intent.succeeded` webhook sets payment to `PAID` and appointment to `CONFIRMED`. Failed and authentication-required payments stay unconfirmed and cannot access video; the patient can retry/complete authentication without another approval.

Rejection and cancellation before charge set `NOT_CHARGED`. Patient cancellations before the appointment starts follow a full-refund rule. Doctor cancellation before charge has no charge; after payment it requests a full refund. `REFUND_PENDING` remains until a verified `refund.updated` webhook reports success or failure.

In-person appointment requests start `NOT_CHARGED`; once approved they use `PAYMENT_DUE_AT_CLINIC`. They never create Stripe payment methods or charges. The assigned doctor can record clinic payment. The app records the doctor's user ID and timestamp for audit.

Payment status is separate from appointment status. The patient sees a test receipt with amount, state, date, Stripe payment reference, and safe card brand/last four when available. It is clearly labeled as a simulated test payment, not a bank transaction. Stripe's test Dashboard is the authoritative external charge/refund record.

## Stripe test configuration

1. Use a Stripe account in test mode. Copy its test secret (`sk_test_...`) and publishable (`pk_test_...`) keys into `apps/api/.env` as `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY`. The payment service rejects a secret key that is not `sk_test_`; never configure live keys.
2. Apply the migration: `npm run db:deploy` (or `npm run db:migrate` for local development).
3. Install Stripe CLI and run `stripe listen --forward-to localhost:4000/api/payments/stripe-webhook`. Copy the CLI's printed `whsec_...` into `STRIPE_WEBHOOK_SECRET` and restart the API.
4. Forward `payment_intent.succeeded`, `payment_intent.payment_failed`, `payment_intent.requires_action`, and `refund.updated`. The webhook verifies Stripe signatures and deduplicates event IDs.
5. In Stripe Elements use the test card `4242 4242 4242 4242`, any future expiry date, and any valid CVC. Never enter real card data in a test transaction.

`apps/api/.env.example` contains fictitious placeholders only. Stripe secret keys stay on the API and are never exposed as `VITE_*` variables. MedConnect stores provider IDs and safe card brand/last four only; card number and CVC go directly to Stripe Elements and are never stored or logged by MedConnect.

## Existing implementation references

- `apps/api/prisma/seed-doctors.ts` — per-type seeded prices.
- `apps/api/prisma/schema.prisma` — pricing snapshot and payment state/provider identifiers.
- `apps/api/src/modules/appointments/appointments.service.ts` — server-side price calculation and appointment lifecycle.
- `apps/api/src/modules/appointments/payments.service.ts` — Stripe SetupIntent, PaymentIntent, refund, and signed webhook handling.
