import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";

export class DebitNoteEffectsError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type ApplyDebitNoteEffectsResult = {
  applied: boolean;
  alreadyApplied: boolean;
  customerBalanceAdjusted: boolean;
  journalEntryCreated: boolean;
};

export async function applyDebitNoteEffects(
  tenantId: string,
  debitNoteId: string,
  actorUserId: string,
): Promise<ApplyDebitNoteEffectsResult> {
  if (!actorUserId) throw new DebitNoteEffectsError("Responsable requerido.", 403);
  await requireTenantOperationalAccess(tenantId);

  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesDebitNote" WHERE "id"=${debitNoteId} AND "tenantId"=${tenantId} FOR UPDATE`;

    const note = await tx.salesDebitNote.findFirst({
      where: { id: debitNoteId, tenantId },
      include: {
        reasons: true,
        sourceSriDocument: {
          select: { id: true, sourceType: true, sourceId: true },
        },
      },
    });

    if (!note) throw new DebitNoteEffectsError("Nota de débito no encontrada.", 404);

    if (note.effectsApplied) {
      return {
        applied: false,
        alreadyApplied: true,
        customerBalanceAdjusted: false,
        journalEntryCreated: false,
      };
    }

    if (note.status !== "AUTHORIZED") {
      throw new DebitNoteEffectsError(
        "La nota de débito debe estar AUTORIZADA por el SRI para aplicar efectos financieros.",
      );
    }

    const saleId = note.saleId ?? (
      note.sourceSriDocument.sourceType === "BASIC_SALE" ? note.sourceSriDocument.sourceId : null
    );

    let customerBalanceAdjusted = false;
    let journalEntryCreated = false;

    if (saleId) {
      const sale = await tx.lightweightSale.findFirst({
        where: { id: saleId, tenantId },
        select: { customerId: true },
      });

      if (sale?.customerId) {
        await tx.lightweightCustomer.update({
          where: { id: sale.customerId, tenantId },
          data: { balance: { increment: note.total } },
        });
        customerBalanceAdjusted = true;
      }
    }

    try {
      const { createJournalEntry } = await import("@/lib/core/accounting-journal");
      const { getMappingByKey } = await import("@/lib/core/accounting-parameters");

      const salesMapping = await getMappingByKey(tenantId, "SALES_TAXABLE");
      const receivablesMapping = await getMappingByKey(tenantId, "CUSTOMER_RECEIVABLE_LOCAL");
      const vatMapping = await getMappingByKey(tenantId, "VAT_OUTPUT");

      if (salesMapping?.accountId && receivablesMapping?.accountId) {
        const reasonsSummary = note.reasons.map((r) => r.description).join(", ");
        const lines: Array<{ accountId: string; debit: string; credit: string; description: string }> = [];

        lines.push({
          accountId: receivablesMapping.accountId,
          debit: note.total.toString(),
          credit: "0",
          description: `ND: Incremento de cuenta por cobrar — ${reasonsSummary}`,
        });

        const subtotal = note.reasons.reduce((s, r) => s + Number(r.amount), 0);
        const taxTotal = note.reasons.reduce((s, r) => s + Number(r.taxAmount), 0);

        lines.push({
          accountId: salesMapping.accountId,
          debit: "0",
          credit: subtotal.toFixed(2),
          description: `ND: Ingreso adicional — ${reasonsSummary}`,
        });

        if (taxTotal > 0 && vatMapping?.accountId) {
          lines.push({
            accountId: vatMapping.accountId,
            debit: "0",
            credit: taxTotal.toFixed(2),
            description: `ND: IVA adicional — ${reasonsSummary}`,
          });
        }

        const entry = await createJournalEntry(tenantId, {
          description: `Nota de débito electrónica: ${reasonsSummary}`,
          sourceType: "SALE_DEBIT_NOTE",
          sourceId: debitNoteId,
          date: note.issueDate,
          lines,
        }, actorUserId);

        if (entry?.id) {
          journalEntryCreated = true;
        }
      }
    } catch {
      // Accounting parameters not configured — effects still valid without journal
    }

    await tx.salesDebitNote.update({
      where: { id: debitNoteId },
      data: {
        effectsApplied: true,
        effectsAppliedAt: new Date(),
        effectsAppliedByUserId: actorUserId,
      },
    });

    return {
      applied: true,
      alreadyApplied: false,
      customerBalanceAdjusted,
      journalEntryCreated,
    };
  }, { timeout: 20000 });
}
