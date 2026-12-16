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
      status: "POSTED",
      date: { lte: dateTo },
      sourceType: { in: ["SALE", "PURCHASE", "PURCHASE_CREDIT_NOTE", "TREASURY"] },
    },
    select: { sourceType: true, sourceId: true },
  });

  const journalSet = new Set(journals.map((j) => `${j.sourceType}:${j.sourceId}`));

  const sales = await prisma.lightweightSale.findMany({
    where: {
      tenantId,
      status: { not: "canceled" },
      OR: [
        { originalIssuedAt: { gte: dateFrom, lte: dateTo } },
        {
          originalIssuedAt: null,
          createdAt: { gte: dateFrom, lte: dateTo },
        },
      ],
    },
    select: {
      id: true,
      total: true,
      createdAt: true,
      originalIssuedAt: true,
    },
  });

  const salesPosted = sales.filter((s) => journalSet.has(`SALE:${s.id}`));
  const salesUnposted = sales.filter((s) => !journalSet.has(`SALE:${s.id}`));

  const purchases = await prisma.purchaseDocument.findMany({
    where: {
      tenantId,
      status: { in: ["REGISTERED", "AUTHORIZED"] },
      OR: [
        { issueDate: { gte: dateFrom, lte: dateTo } },
        {
          issueDate: null,
          createdAt: { gte: dateFrom, lte: dateTo },
        },
      ],
    },
    select: {
      id: true,
      total: true,
      createdAt: true,
      issueDate: true,
      documentType: true,
      supplierDocumentNumber: true,
    },
  });

  const purchaseHasJournal = (p: typeof purchases[number]) =>
    journalSet.has(
      `${p.documentType === "CREDIT_NOTE" ? "PURCHASE_CREDIT_NOTE" : "PURCHASE"}:${p.id}`,
    );

  const purchasesPosted = purchases.filter(purchaseHasJournal);
  const purchasesUnposted = purchases.filter(p => !purchaseHasJournal(p));

  const movements = await prisma.treasuryMovement.findMany({
    where: {
      tenantId,
      status: { in: ["CONFIRMED", "RECONCILED"] },
      date: { gte: dateFrom, lte: dateTo },
    },
    select: { id: true, amount: true, date: true, description: true },
  });

  const financialMovements = await prisma.treasuryMovement.findMany({
    where: {
      tenantId,
      id: { in: movements.map(m => m.id) },
    },
  });

  const financialMap = new Map(
    financialMovements.map(m => [m.id, m]),
  );

  const recognized = new Set<string>();

  for (const movement of financialMovements) {
    const direct = await prisma.accountingJournalEntry.findFirst({
      where: {
        tenantId,
        sourceType: "TREASURY",
        sourceId: movement.id,
        date: { lte: dateTo },
        status: { in: ["POSTED", "REVERSED"] },
      },
      select: { id: true },
    });

    if (direct) {
      recognized.add(movement.id);
      continue;
    }

    if (movement.sourceType === "SALE_REFUND") {
      const refund = await prisma.saleRefund.findFirst({
        where: {
          tenantId,
          movementId: movement.id,
          id: movement.sourceId,
        },
      });

      if (refund) {
        const entry = await prisma.accountingJournalEntry.findFirst({
          where: {
            tenantId,
            id: refund.journalEntryId,
            sourceType: "TREASURY",
            sourceId: refund.id,
            date: { lte: dateTo },
            status: { in: ["POSTED", "REVERSED"] },
          },
        });

        if (entry) recognized.add(movement.id);
      }

      continue;
    }

    if (movement.reversalOfId) {
      const original = await prisma.accountingJournalEntry.findFirst({
        where: {
          tenantId,
          sourceType: "TREASURY",
          sourceId: movement.reversalOfId,
        },
        select: { id: true },
      });

      if (original) {
        const reversal = await prisma.accountingJournalEntry.findFirst({
          where: {
            tenantId,
            reversalOfId: original.id,
            sourceType: "REVERSAL",
            date: { lte: dateTo },
            status: { in: ["POSTED", "REVERSED"] },
          },
        });

        if (reversal) recognized.add(movement.id);
      }

      continue;
    }

    const isTransfer =
      movement.sourceType === "TRANSFER" &&
      movement.transferGroupId !== null;

    const isCardSettlement =
      movement.sourceType === "CARD" &&
      movement.movementType === "CARD_SETTLEMENT";

    if (movement.direction !== "OUT" ||
        (!isTransfer && !isCardSettlement)) {
      continue;
    }

    const counterparts = await prisma.treasuryMovement.findMany({
      where: {
        tenantId,
        sourceType: movement.sourceType,
        sourceId: movement.sourceId,
        movementType: movement.movementType,
        transferGroupId: movement.transferGroupId,
        direction: "IN",
        accountId: { not: movement.accountId },
        amount: movement.amount,
        date: movement.date,
        status: { in: ["CONFIRMED", "RECONCILED"] },
      },
      select: { id: true },
      take: 2,
    });

    if (counterparts.length !== 1) continue;

    const shared = await prisma.accountingJournalEntry.findFirst({
      where: {
        tenantId,
        sourceType: "TREASURY",
        sourceId: counterparts[0].id,
        date: { lte: dateTo },
        status: { in: ["POSTED", "REVERSED"] },
      },
      select: { id: true },
    });

    if (shared) recognized.add(movement.id);
  }

  const movementHasJournal = (m: typeof movements[number]) =>
    financialMap.has(m.id) && recognized.has(m.id);

  const movementsPosted = movements.filter(movementHasJournal);
  const movementsUnposted = movements.filter(m => !movementHasJournal(m));

  const unpostedItems: ReconciliationItem[] = [
    ...salesUnposted.map((s) => ({
      sourceType: "SALE" as const,
      sourceId: s.id,
      description: `Venta ${s.id}`,
      total: s.total,
      date: s.originalIssuedAt ?? s.createdAt,
      hasJournal: false,
    })),
    ...purchasesUnposted.map((p) => ({
      sourceType: "PURCHASE" as const,
      sourceId: p.id,
      description: `Compra ${p.supplierDocumentNumber ?? p.id}`,
      total: p.total,
      date: p.issueDate ?? p.createdAt,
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
