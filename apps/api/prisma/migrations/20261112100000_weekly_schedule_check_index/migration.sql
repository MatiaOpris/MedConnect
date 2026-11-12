-- Program săptămânal (#97): plasă de siguranță în DB.
-- Orele sunt text "HH:mm", deci comparația lexicografică este corectă.

-- Endpointul anterior (PUT /doctors/schedule) nu verifica ordinea orelor, deci pot exista rânduri
-- cu end_time <= start_time. Sunt intervale de lucru imposibile (durată zero sau negativă); le eliminăm
-- ca să nu blocheze adăugarea constrângerii la deploy.
DELETE FROM "weekly_schedules" WHERE "end_time" <= "start_time";

ALTER TABLE "weekly_schedules"
  ADD CONSTRAINT "weekly_schedules_time_range_check" CHECK ("end_time" > "start_time");

-- CreateIndex: programul unui medic
CREATE INDEX "weekly_schedules_doctor_id_idx" ON "weekly_schedules"("doctor_id");
