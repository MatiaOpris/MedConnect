-- CreateTable
CREATE TABLE IF NOT EXISTS "specialties" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "specialties_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "specialties_name_key" ON "specialties"("name");

-- Reference data: a few specialties available from the very first migration.
-- Idempotent on the unique name, so the Prisma seed (prisma/seed.ts) can upsert the same rows.
INSERT INTO "specialties" ("id", "name", "description") VALUES
    (gen_random_uuid()::text, 'Cardiologie', 'Diagnostic și tratament al afecțiunilor inimii și vaselor sanguine'),
    (gen_random_uuid()::text, 'Dermatologie', 'Tratamentul bolilor de piele, păr și unghii'),
    (gen_random_uuid()::text, 'Neurologie', 'Tratamentul bolilor sistemului nervos central și periferic'),
    (gen_random_uuid()::text, 'Pediatrie', 'Îngrijire medicală pentru bebeluși, copii și adolescenți'),
    (gen_random_uuid()::text, 'Medicină Generală', 'Asistență medicală primară și preventivă')
ON CONFLICT ("name") DO NOTHING;
