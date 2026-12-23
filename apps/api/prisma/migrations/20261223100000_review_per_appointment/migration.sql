-- Recenzii legate de o programare (#48). appointment_id rămâne NULL pentru recenziile existente.
-- AlterTable
ALTER TABLE "doctor_reviews" ADD COLUMN     "appointment_id" TEXT,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE UNIQUE INDEX "doctor_reviews_appointment_id_key" ON "doctor_reviews"("appointment_id");

-- CreateIndex
CREATE INDEX "doctor_reviews_doctor_id_created_at_idx" ON "doctor_reviews"("doctor_id", "created_at");

-- AddForeignKey
ALTER TABLE "doctor_reviews" ADD CONSTRAINT "doctor_reviews_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
