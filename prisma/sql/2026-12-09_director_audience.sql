-- Director assessments and live sessions can be for teachers or students.
-- Additive only. Apply with:
--   npx prisma db execute --file prisma/sql/2026-12-09_director_audience.sql
-- Do not use `prisma db push` on this database (it would drop "temp_images").

ALTER TABLE "director_assessments" ADD COLUMN IF NOT EXISTS "audience" TEXT NOT NULL DEFAULT 'teachers';
ALTER TABLE "director_live_sessions" ADD COLUMN IF NOT EXISTS "audience" TEXT NOT NULL DEFAULT 'teachers';
