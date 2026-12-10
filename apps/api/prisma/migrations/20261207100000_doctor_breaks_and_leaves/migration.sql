-- Breaks and leave days of the doctors (#98)

-- CreateTable
CREATE TABLE "doctor_breaks" (
    "id" TEXT NOT NULL,
    "doctor_id" TEXT NOT NULL,
    "day_of_week" "DayOfWeek" NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,

    CONSTRAINT "doctor_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_leaves" (
    "id" TEXT NOT NULL,
    "doctor_id" TEXT NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "doctor_breaks_doctor_id_idx" ON "doctor_breaks"("doctor_id");

-- CreateIndex
CREATE INDEX "doctor_leaves_doctor_id_start_date_idx" ON "doctor_leaves"("doctor_id", "start_date");

-- AddForeignKey
ALTER TABLE "doctor_breaks" ADD CONSTRAINT "doctor_breaks_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_leaves" ADD CONSTRAINT "doctor_leaves_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctor_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Safety net in the database, the API checks the same rules
-- The times are text "HH:mm", so comparing them as text is correct
ALTER TABLE "doctor_breaks"
  ADD CONSTRAINT "doctor_breaks_time_range_check" CHECK ("end_time" > "start_time");

ALTER TABLE "doctor_leaves"
  ADD CONSTRAINT "doctor_leaves_date_range_check" CHECK ("end_date" >= "start_date");
