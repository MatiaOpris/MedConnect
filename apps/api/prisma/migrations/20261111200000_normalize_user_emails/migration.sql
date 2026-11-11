-- Emailurile sunt normalizate de schemele Zod partajate (trim + lowercase) la înregistrare și login.
-- Conturile create înainte de normalizare pot avea majuscule/spații și n-ar mai putea face login,
-- iar aceeași adresă ar putea fi înregistrată a doua oară în altă formă.

-- Oprim migrația dacă normalizarea ar uni două conturi existente: trebuie rezolvat manual.
DO $$
BEGIN
  IF EXISTS (
    SELECT lower(btrim("email"))
    FROM "users"
    GROUP BY lower(btrim("email"))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'users: există conturi care diferă doar prin majuscule/spații în email; rezolvați-le înainte de migrare.';
  END IF;
END $$;

UPDATE "users"
SET "email" = lower(btrim("email"))
WHERE "email" <> lower(btrim("email"));

-- Garanție la nivel de bază de date: împreună cu cheia unică pe "email",
-- unicitatea devine efectiv insensibilă la majuscule.
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_normalized_check" CHECK ("email" = lower(btrim("email")));
