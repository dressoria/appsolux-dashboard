-- Phase 4.6: Add effectsApplied fields to SalesDebitNote for idempotent financial effects
ALTER TABLE "SalesDebitNote" ADD COLUMN IF NOT EXISTS "effectsApplied" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SalesDebitNote" ADD COLUMN IF NOT EXISTS "effectsAppliedAt" TIMESTAMP(3);
ALTER TABLE "SalesDebitNote" ADD COLUMN IF NOT EXISTS "effectsAppliedByUserId" TEXT;

-- Phase 4.6: Add SALE_DEBIT_NOTE to AccountingSourceType enum for journal entries
ALTER TYPE "AccountingSourceType" ADD VALUE IF NOT EXISTS 'SALE_DEBIT_NOTE';
