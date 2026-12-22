-- AlterTable: add tenantId, origin, updatedAt to TaxWithholdingCode
ALTER TABLE "TaxWithholdingCode" ADD COLUMN "tenantId" TEXT;
ALTER TABLE "TaxWithholdingCode" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'GENERAL';
ALTER TABLE "TaxWithholdingCode" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "TaxWithholdingCode_tenantId_idx" ON "TaxWithholdingCode"("tenantId");

-- AddForeignKey
ALTER TABLE "TaxWithholdingCode" ADD CONSTRAINT "TaxWithholdingCode_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
