-- AlterTable
ALTER TABLE "AccountingJournalLine" ADD COLUMN "projectId" TEXT;

-- AddForeignKey
ALTER TABLE "AccountingJournalLine" ADD CONSTRAINT "AccountingJournalLine_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "AccountingCostCenter"("id") ON DELETE SET NULL ON UPDATE CASCADE;
