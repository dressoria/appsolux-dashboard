-- Phase 1.2: Cancellation audit fields and new enum values
-- Non-destructive migration: adds optional columns and new enum values only.

-- Add cancellation audit fields to LightweightSale
ALTER TABLE "LightweightSale" ADD COLUMN "canceledAt" TIMESTAMP(3);
ALTER TABLE "LightweightSale" ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "LightweightSale" ADD COLUMN "canceledByUserId" TEXT;

-- Add sale_return to LightweightStockMovementType enum
ALTER TYPE "LightweightStockMovementType" ADD VALUE IF NOT EXISTS 'sale_return';

-- Add CREDIT_NOTE_REFUND to TreasuryMovementType enum
ALTER TYPE "TreasuryMovementType" ADD VALUE IF NOT EXISTS 'CREDIT_NOTE_REFUND';

-- Add CREDIT_NOTE to AccountingSourceType enum
ALTER TYPE "AccountingSourceType" ADD VALUE IF NOT EXISTS 'CREDIT_NOTE';
