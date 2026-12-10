-- Phase 6.1: Ecuador catalog fields
-- Additive columns on AccountingAccount and AccountingPlan

ALTER TABLE "AccountingAccount" ADD COLUMN IF NOT EXISTS "superciaCode" TEXT;
ALTER TABLE "AccountingAccount" ADD COLUMN IF NOT EXISTS "origin" TEXT;
ALTER TABLE "AccountingPlan" ADD COLUMN IF NOT EXISTS "version" TEXT;
