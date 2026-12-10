-- AlterEnum
ALTER TYPE "LightweightPaymentMethod" ADD VALUE 'advance';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AccountingAccountMappingKey" ADD VALUE 'TREASURY_CASH_DIFFERENCE_GAIN';
ALTER TYPE "AccountingAccountMappingKey" ADD VALUE 'TREASURY_CASH_DIFFERENCE_LOSS';
ALTER TYPE "AccountingAccountMappingKey" ADD VALUE 'TREASURY_BANK_FEES';
ALTER TYPE "AccountingAccountMappingKey" ADD VALUE 'TREASURY_OTHER_INCOME';
ALTER TYPE "AccountingAccountMappingKey" ADD VALUE 'TREASURY_OTHER_EXPENSE';

-- AlterEnum
ALTER TYPE "TreasuryMovementType" ADD VALUE 'BANK_FEE';

-- AlterTable
ALTER TABLE "LightweightPayment" ADD COLUMN     "reversalReason" TEXT,
ADD COLUMN     "reversedAt" TIMESTAMP(3),
ADD COLUMN     "reversedByUserId" TEXT;

-- AlterTable
ALTER TABLE "PurchasePayment" ADD COLUMN     "reversalReason" TEXT,
ADD COLUMN     "reversedAt" TIMESTAMP(3),
ADD COLUMN     "reversedByUserId" TEXT;

-- AlterTable
ALTER TABLE "TreasuryAccount" ADD COLUMN     "accountingAccountId" TEXT;

-- AlterTable
ALTER TABLE "AdvanceApplication" ADD COLUMN     "purchasePaymentId" TEXT,
ADD COLUMN     "reversalReason" TEXT,
ADD COLUMN     "reversedAt" TIMESTAMP(3),
ADD COLUMN     "reversedByUserId" TEXT,
ADD COLUMN     "salePaymentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceApplication_salePaymentId_key" ON "AdvanceApplication"("salePaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "AdvanceApplication_purchasePaymentId_key" ON "AdvanceApplication"("purchasePaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingAccount_id_tenantId_key" ON "AccountingAccount"("id", "tenantId");

-- AddForeignKey
ALTER TABLE "TreasuryAccount" ADD CONSTRAINT "TreasuryAccount_accountingAccountId_tenantId_fkey" FOREIGN KEY ("accountingAccountId", "tenantId") REFERENCES "AccountingAccount"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceApplication" ADD CONSTRAINT "AdvanceApplication_salePaymentId_fkey" FOREIGN KEY ("salePaymentId") REFERENCES "LightweightPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdvanceApplication" ADD CONSTRAINT "AdvanceApplication_purchasePaymentId_fkey" FOREIGN KEY ("purchasePaymentId") REFERENCES "PurchasePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
