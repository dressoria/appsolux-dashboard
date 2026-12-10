-- Phase 4.5: Add source types for debit notes and remission guides
ALTER TYPE "SriDocumentSourceType" ADD VALUE IF NOT EXISTS 'SALES_DEBIT_NOTE';
ALTER TYPE "SriDocumentSourceType" ADD VALUE IF NOT EXISTS 'REFERRAL_GUIDE';
