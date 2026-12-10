-- Phase 4.2: Credit note electronic invoicing support

-- Add SALES_CREDIT_NOTE to SriDocumentSourceType enum
ALTER TYPE "SriDocumentSourceType" ADD VALUE IF NOT EXISTS 'SALES_CREDIT_NOTE';

-- Add effects tracking to SalesCreditNote
ALTER TABLE "SalesCreditNote" ADD COLUMN IF NOT EXISTS "effectsApplied" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SalesCreditNote" ADD COLUMN IF NOT EXISTS "effectsAppliedAt" TIMESTAMP(3);
ALTER TABLE "SalesCreditNote" ADD COLUMN IF NOT EXISTS "effectsAppliedByUserId" TEXT;
