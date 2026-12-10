import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";

export type ReconciliationItem = {
  sourceType: string;
  sourceId: string;
  description: string;
  total: Decimal;
  date: Date;
  hasJournal: boolean;
};

export type ReconciliationSummary = {
  sales: { total: number; posted: number; unposted: number };
  purchases: { total: number; posted: number; unposted: number };
  treasuryMovements: { total: number; posted: number; unposted: number };
  unpostedItems: ReconciliationItem[];
};

export async function getReconciliationSummary(
  tenantId: string,
  dateFrom: Date,
  dateTo: Date,
): Promise<ReconciliationSummary> {
  const prisma = getPrismaClient();

  const journals = await prisma.accountingJournalEntry.findMany({
    where: {
      tenantId,
      status: { in: ["POSTED", "REVERSED"] },
      date: { gte: dateFrom, lte: dateTo },
    },
    select: { sourceType: true, sourceId: true },
  });

  const journalSet = new Set(journals.map((j) => `${j.sourceType}:${j.sourceId}`));

  const sales = await prisma.lightweightSale.findMany({
    where: {
      tenantId,
      status: { not: "canceled" },
      createdAt: { gte: dateFrom, lte: dateTo },
    },
    select: { id: true, total: true, createdAt: true },
  });

  const salesPosted = sales.filter((s) => journalSet.has(`SALE:${s.id}`));
  const salesUnposted = sales.filter((s) => !journalSet.has(`SALE:${s.id}`));

  const purchases = await prisma.purchaseDocument.findMany({
    where: {
      tenantId,
      status: { in: ["REGISTERED", "AUTHORIZED"] },
      createdAt: { gte: dateFrom, lte: dateTo },
    },
    select: { id: true, total: true, createdAt: true, supplierDocumentNumber: true },
  });

  const purchasesPosted = purchases.filter((p) => journalSet.has(`PURCHASE:${p.id}`));
  const purchasesUnposted = purchases.filter((p) => !journalSet.has(`PURCHASE:${p.id}`));

  const movements = await prisma.treasuryMovement.findMany({
    where: {
      tenantId,
      status: { in: ["CONFIRMED", "RECONCILED"] },
      date: { gte: dateFrom, lte: dateTo },
    },
    select: { id: true, amount: true, date: true, description: true },
  });

  const movementsPosted = movements.filter((m) => journalSet.has(`TREASURY:${m.id}`));
  const movementsUnposted = movements.filter((m) => !journalSet.has(`TREASURY:${m.id}`));

  const unpostedItems: ReconciliationItem[] = [
    ...salesUnposted.map((s) => ({
      sourceType: "SALE" as const,
      sourceId: s.id,
      description: `Venta ${s.id}`,
      total: s.total,
      date: s.createdAt,
      hasJournal: false,
    })),
    ...purchasesUnposted.map((p) => ({
      sourceType: "PURCHASE" as const,
      sourceId: p.id,
      description: `Compra ${p.supplierDocumentNumber ?? p.id}`,
      total: p.total,
      date: p.createdAt,
      hasJournal: false,
    })),
    ...movementsUnposted.map((m) => ({
      sourceType: "TREASURY" as const,
      sourceId: m.id,
      description: m.description,
      total: m.amount,
      date: m.date,
      hasJournal: false,
    })),
  ];

  unpostedItems.sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    sales: {
      total: sales.length,
      posted: salesPosted.length,
      unposted: salesUnposted.length,
    },
    purchases: {
      total: purchases.length,
      posted: purchasesPosted.length,
      unposted: purchasesUnposted.length,
    },
    treasuryMovements: {
      total: movements.length,
      posted: movementsPosted.length,
      unposted: movementsUnposted.length,
    },
    unpostedItems,
  };
}
