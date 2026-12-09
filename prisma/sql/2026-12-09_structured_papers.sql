-- Structured question papers (format 2): additive only.
-- Apply with:  npx prisma db execute --file prisma/sql/2026-12-09_structured_papers.sql
-- NOTE: do not use `prisma db push` on this database — the live DB has a
-- "temp_images" table that is not in schema.prisma and db push would drop it.

ALTER TABLE "assessments" ADD COLUMN IF NOT EXISTS "format" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "paper" JSONB,
ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'ai';

ALTER TABLE "director_assessments" ADD COLUMN IF NOT EXISTS "format" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "paper" JSONB,
ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'ai';

ALTER TABLE "recruitment_assessments" ADD COLUMN IF NOT EXISTS "format" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "paper" JSONB,
ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'ai';

ALTER TABLE "live_session_participants" ADD COLUMN IF NOT EXISTS "marksScored" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "scoreDetail" JSONB,
ADD COLUMN IF NOT EXISTS "sectionState" JSONB;

ALTER TABLE "director_live_session_participants" ADD COLUMN IF NOT EXISTS "marksScored" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "scoreDetail" JSONB,
ADD COLUMN IF NOT EXISTS "sectionState" JSONB;

ALTER TABLE "recruitment_live_session_participants" ADD COLUMN IF NOT EXISTS "marksScored" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "maxScore" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "scoreDetail" JSONB,
ADD COLUMN IF NOT EXISTS "sectionState" JSONB;

CREATE TABLE IF NOT EXISTS "paper_templates" (
    "id" TEXT NOT NULL,
    "panel" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "ownerName" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "blueprint" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "paper_templates_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "paper_templates_panel_ownerId_idx" ON "paper_templates"("panel", "ownerId");
