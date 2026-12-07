-- GDPR (#37): data consimțământului și marcajul de cont șters (anonimizat).
ALTER TABLE "users"
  ADD COLUMN "gdpr_consent_at" TIMESTAMP(3),
  ADD COLUMN "deleted_at" TIMESTAMP(3);

-- Conturile existente cu consimțământ nu au data reală a acordului: cea mai bună
-- aproximare este data creării contului, când formularul de înregistrare l-a cerut.
UPDATE "users"
SET "gdpr_consent_at" = "created_at"
WHERE "gdpr_consent" = true AND "gdpr_consent_at" IS NULL;
