-- Phase 4.7: Add email delivery tracking fields to SriDocument
ALTER TABLE "SriDocument" ADD COLUMN IF NOT EXISTS "emailStatus" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "SriDocument" ADD COLUMN IF NOT EXISTS "emailSentAt" TIMESTAMP(3);
ALTER TABLE "SriDocument" ADD COLUMN IF NOT EXISTS "emailError" TEXT;
ALTER TABLE "SriDocument" ADD COLUMN IF NOT EXISTS "emailAttempts" INTEGER NOT NULL DEFAULT 0;

-- Index for recovery cron: find AUTHORIZED documents with pending email
CREATE INDEX IF NOT EXISTS "SriDocument_emailStatus_status_idx"
  ON "SriDocument" ("emailStatus", "status")
  WHERE "status" = 'AUTHORIZED';
