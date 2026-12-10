-- AI tools and API keys for the director's Settings page.
-- Apply with:
--   npx prisma db execute --file prisma/sql/2026-12-10c_ai_settings.sql
-- Only adds two tables. Do not use `prisma db push` on this database
-- (it would drop "temp_images").

CREATE TABLE IF NOT EXISTS "ai_tools" (
  "id" TEXT PRIMARY KEY,
  "provider" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "baseUrl" TEXT NOT NULL DEFAULT '',
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "textModels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "imageModels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "speechModels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "ai_keys" (
  "id" TEXT PRIMARY KEY,
  "toolId" TEXT NOT NULL REFERENCES "ai_tools"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "label" TEXT NOT NULL,
  "secret" TEXT NOT NULL,
  "last4" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'untested',
  "lastError" TEXT NOT NULL DEFAULT '',
  "lastErrorAt" TIMESTAMP(3),
  "lastUsedAt" TIMESTAMP(3),
  "uses" INTEGER NOT NULL DEFAULT 0,
  "fails" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ai_keys_toolId_idx" ON "ai_keys"("toolId");
