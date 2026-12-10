-- AlterEnum
ALTER TYPE "TreasuryMovementType" ADD VALUE 'SALE_REFUND';

-- AlterEnum
ALTER TYPE "TreasurySourceType" ADD VALUE 'SALE_REFUND';

-- CreateTable
CREATE TABLE "SaleRefundObligation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "collectedAmount" DECIMAL(14,2) NOT NULL,
    "liabilityAccountId" TEXT,
    "recognitionJournalEntryId" TEXT,
    "refundedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SaleRefundObligation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SaleRefund" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "obligationId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "salePaymentId" TEXT NOT NULL,
    "originalMovementId" TEXT,
    "originalSessionId" TEXT,
    "movementId" TEXT NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responsibleUserId" TEXT NOT NULL,
    "evidence" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "requestFingerprint" TEXT NOT NULL,

    CONSTRAINT "SaleRefund_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefundObligation_saleId_key" ON "SaleRefundObligation"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefundObligation_recognitionJournalEntryId_key" ON "SaleRefundObligation"("recognitionJournalEntryId");

-- CreateIndex
CREATE INDEX "SaleRefundObligation_tenantId_idx" ON "SaleRefundObligation"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefundObligation_id_tenantId_saleId_key" ON "SaleRefundObligation"("id", "tenantId", "saleId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefundObligation_saleId_tenantId_key" ON "SaleRefundObligation"("saleId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefundObligation_id_tenantId_key" ON "SaleRefundObligation"("id", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefund_movementId_key" ON "SaleRefund"("movementId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefund_journalEntryId_key" ON "SaleRefund"("journalEntryId");

-- CreateIndex
CREATE INDEX "SaleRefund_tenantId_obligationId_idx" ON "SaleRefund"("tenantId", "obligationId");

-- CreateIndex
CREATE INDEX "SaleRefund_salePaymentId_idx" ON "SaleRefund"("salePaymentId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefund_movementId_tenantId_key" ON "SaleRefund"("movementId", "tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefund_tenantId_requestKey_key" ON "SaleRefund"("tenantId", "requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "SaleRefund_tenantId_method_reference_key" ON "SaleRefund"("tenantId", "method", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "LightweightPayment_id_saleId_key" ON "LightweightPayment"("id", "saleId");

-- AddForeignKey
ALTER TABLE "SaleRefundObligation" ADD CONSTRAINT "SaleRefundObligation_saleId_tenantId_fkey" FOREIGN KEY ("saleId", "tenantId") REFERENCES "LightweightSale"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_obligationId_tenantId_saleId_fkey" FOREIGN KEY ("obligationId", "tenantId", "saleId") REFERENCES "SaleRefundObligation"("id", "tenantId", "saleId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_salePaymentId_saleId_fkey" FOREIGN KEY ("salePaymentId", "saleId") REFERENCES "LightweightPayment"("id", "saleId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_originalSessionId_tenantId_fkey" FOREIGN KEY ("originalSessionId", "tenantId") REFERENCES "CashSession"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_originalMovementId_tenantId_fkey" FOREIGN KEY ("originalMovementId", "tenantId") REFERENCES "TreasuryMovement"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_movementId_tenantId_fkey" FOREIGN KEY ("movementId", "tenantId") REFERENCES "TreasuryMovement"("id", "tenantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Monetary bounds are also enforced on direct writes.
ALTER TABLE "SaleRefundObligation" ADD CONSTRAINT "SaleRefundObligation_amount_bounds"
  CHECK ("collectedAmount" > 0 AND "refundedAmount" >= 0 AND "refundedAmount" <= "collectedAmount");
ALTER TABLE "SaleRefund" ADD CONSTRAINT "SaleRefund_positive_amount" CHECK ("amount" > 0);
