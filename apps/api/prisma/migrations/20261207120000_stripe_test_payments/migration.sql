CREATE TYPE "PaymentStatus" AS ENUM ('METHOD_REQUIRED', 'AWAITING_APPROVAL', 'PAYMENT_DUE_AT_CLINIC', 'PROCESSING', 'REQUIRES_ACTION', 'PAID', 'PAYMENT_FAILED', 'REFUND_PENDING', 'REFUNDED', 'REFUND_FAILED', 'NOT_CHARGED');

ALTER TABLE "users" ADD COLUMN "stripe_customer_id" TEXT;
CREATE UNIQUE INDEX "users_stripe_customer_id_key" ON "users"("stripe_customer_id");

ALTER TABLE "appointments"
  ADD COLUMN "currency" VARCHAR(3) NOT NULL DEFAULT 'ron',
  ADD COLUMN "payment_status" "PaymentStatus" NOT NULL DEFAULT 'NOT_CHARGED',
  ADD COLUMN "stripe_payment_method_id" TEXT,
  ADD COLUMN "payment_card_brand" TEXT,
  ADD COLUMN "payment_card_last4" VARCHAR(4),
  ADD COLUMN "stripe_setup_intent_id" TEXT,
  ADD COLUMN "stripe_payment_intent_id" TEXT,
  ADD COLUMN "stripe_refund_id" TEXT,
  ADD COLUMN "doctor_approved_at" TIMESTAMP(3),
  ADD COLUMN "payment_attempt" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "payment_marked_paid_by" TEXT,
  ADD COLUMN "payment_marked_paid_at" TIMESTAMP(3),
  ADD COLUMN "payment_updated_at" TIMESTAMP(3);

UPDATE "appointments" SET "payment_status" = 'PAYMENT_DUE_AT_CLINIC' WHERE "type" = 'IN_PERSON' AND "status" = 'CONFIRMED';

CREATE TABLE "stripe_webhook_events" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stripe_webhook_events_pkey" PRIMARY KEY ("id")
);
