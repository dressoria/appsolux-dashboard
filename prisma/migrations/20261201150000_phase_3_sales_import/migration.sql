-- Phase 3: Sales Import modes and tracking fields

-- Import mode enum
CREATE TYPE "SalesImportMode" AS ENUM ('HISTORICAL', 'MIGRATION', 'NEW_SALE');

-- SalesImportBatch: add import mode, warehouse selection, skip/error tracking
ALTER TABLE "SalesImportBatch" ADD COLUMN "importMode" "SalesImportMode" NOT NULL DEFAULT 'HISTORICAL';
ALTER TABLE "SalesImportBatch" ADD COLUMN "warehouseId" TEXT;
ALTER TABLE "SalesImportBatch" ADD COLUMN "skippedSales" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SalesImportBatch" ADD COLUMN "errorMessages" JSONB;

-- ExternalSalesDocument: add import mode, effects tracking, linked sale
ALTER TABLE "ExternalSalesDocument" ADD COLUMN "importMode" "SalesImportMode" NOT NULL DEFAULT 'HISTORICAL';
ALTER TABLE "ExternalSalesDocument" ADD COLUMN "effectsApplied" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "ExternalSalesDocument" ADD COLUMN "linkedSaleId" TEXT;
