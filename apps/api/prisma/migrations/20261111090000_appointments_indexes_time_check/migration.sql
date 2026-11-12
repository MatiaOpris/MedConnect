-- Programări (#68): integritatea intervalului de timp și indexuri pentru interogările din Sprint 2.
-- Tabelul "appointments" și constrângerea anti-suprapunere "no_overlapping_appointments"
-- există deja în migrația inițială; aici le completăm.

-- Un interval valid are sfârșitul strict după început.
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_time_range_check" CHECK ("end_time" > "start_time");

-- CreateIndex: programările unui pacient, în ordine cronologică
CREATE INDEX "appointments_patient_id_start_time_idx" ON "appointments"("patient_id", "start_time");

-- CreateIndex: agenda unui medic, în ordine cronologică
CREATE INDEX "appointments_doctor_id_start_time_idx" ON "appointments"("doctor_id", "start_time");
