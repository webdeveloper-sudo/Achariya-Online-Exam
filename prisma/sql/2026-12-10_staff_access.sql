-- One staff login + director-managed page access.
-- Apply with:
--   npx prisma db execute --file prisma/sql/2026-12-10_staff_access.sql
-- Do not use `prisma db push` on this database (it would drop "temp_images").

-- The default on ADD COLUMN gives admins that already exist every admin page
-- they can open today; the default is then cleared so new admins start with none.
ALTER TABLE "admins" ADD COLUMN IF NOT EXISTS "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "admins" ADD COLUMN IF NOT EXISTS "pages" TEXT[] NOT NULL
  DEFAULT ARRAY['teachers','assessments','live_sessions','recruiter_candidates','recruiter_sessions','recruiter_assessments']::TEXT[];
ALTER TABLE "admins" ALTER COLUMN "pages" SET DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "teachers" ADD COLUMN IF NOT EXISTS "staffRole" TEXT NOT NULL DEFAULT 'Teacher';
ALTER TABLE "teachers" ADD COLUMN IF NOT EXISTS "pages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
