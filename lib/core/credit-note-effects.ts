import "@/lib/security/server-only";
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";

export class CreditNoteEffectsError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type ApplyCreditNoteEffectsResult = {
  applied: boolean;
  alreadyApplied: boolean;
  inventoryRestored: boolean;
  customerBalanceAdjusted: boolean;
  journalEntryCreated: boolean;
};

export async function applyCreditNoteEffects(
  tenantId: string,
  creditNoteId: string,
  actorUserId: string,
  options?: { returnInventory?: boolean },
): Promise<ApplyCreditNoteEffectsResult> {
  if (!actorUserId) throw new CreditNoteEffectsError("Responsable requerido.", 403);
  await requireTenantOperationalAccess(tenantId);

  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "SalesCreditNote" WHERE "id"=${creditNoteId} AND "tenantId"=${tenantId} FOR UPDATE`;

    const note = await tx.salesCreditNote.findFirst({
      where: { id: creditNoteId, tenantId },
      include: {
        items: true,
        sourceSriDocument: {
          select: { id: true, sourceType: true, sourceId: true },
        },
      },
    });

    if (!note) throw new CreditNoteEffectsError("Nota de crédito no encontrada.", 404);

    if (note.effectsApplied) {
      return {
        applied: false,
        alreadyApplied: true,
        inventoryRestored: false,
        customerBalanceAdjusted: false,
        journalEntryCreated: false,
      };
    }

    if (note.status !== "AUTHORIZED") {
      throw new CreditNoteEffectsError(
        "La nota de crédito debe estar AUTORIZADA por el SRI para aplicar efectos financieros.",
      );
    }

    const saleId = note.saleId ?? (
      note.sourceSriDocument.sourceType === "BASIC_SALE" ? note.sourceSriDocument.sourceId : null
    );

    let inventoryRestored = false;
    let customerBalanceAdjusted = false;
    let journalEntryCreated = false;

    // K14: Inventory restoration — only on physical return
    if (options?.returnInventory && note.creditNoteType === "RETURN" && saleId) {
      const sale = await tx.lightweightSale.findFirst({
        where: { id: saleId, tenantId },
        select: { warehouseId: true },
      });

      if (sale) {
        const warehouse = sale.warehouseId
          ? await tx.inventoryWarehouse.findFirst({ where: { id: sale.warehouseId, tenantId }, select: { id: true } })
          : await tx.inventoryWarehouse.findFirst({ where: { tenantId, isDefault: true, active: true }, select: { id: true } });

        if (warehouse) {
          for (const item of note.items) {
            if (!item.productId) continue;
            const product = await tx.lightweightProduct.findFirst({
              where: { id: item.productId, tenantId, trackInventory: true, type: "PRODUCT" },
              select: { id: true },
            });
            if (!product) continue;

            const quantity = Number(item.quantity);
            if (quantity <= 0 || !Number.isFinite(quantity)) continue;

            await tx.inventoryMovement.create({
              data: {
                tenantId,
                productId: product.id,
                warehouseId: warehouse.id,
                quantity,
                direction: "IN",
                movementType: "SALE_RETURN",
                date: new Date(),
                sourceType: "CREDIT_NOTE",
                sourceId: creditNoteId,
                createdByUserId: actorUserId,
              },
            });

            await tx.lightweightProduct.update({
              where: { id: product.id },
              data: { stock: { increment: quantity } },
            });

            inventoryRestored = true;
          }
        }
      }
    }

    // K15: Customer balance adjustment (accounts receivable reduction)
    if (saleId) {
      const sale = await tx.lightweightSale.findFirst({
        where: { id: saleId, tenantId },
        select: { customerId: true },
      });

      if (sale?.customerId) {
        const creditAmount = note.total;
        await tx.lightweightCustomer.update({
          where: { id: sale.customerId, tenantId },
          data: { balance: { decrement: creditAmount } },
        });
        customerBalanceAdjusted = true;
      }
    }

    // K16/K17: Accounting journal entry for the credit note
    try {
      const { createJournalEntry } = await import("@/lib/core/accounting-journal");
      const { getMappingByKey } = await import("@/lib/core/accounting-parameters");

      const isReturn = note.creditNoteType === "RETURN";
      const salesKeyBase = isReturn ? "SALES_CREDIT_NOTE_RETURN" : "SALES_CREDIT_NOTE_DISCOUNT";
      const salesMapping = await getMappingByKey(tenantId, `${salesKeyBase}_TAXABLE` as never);
      const receivablesMapping = await getMappingByKey(tenantId, "CUSTOMER_RECEIVABLE_LOCAL");
      const vatMapping = Number(note.tax) > 0 ? await getMappingByKey(tenantId, "VAT_OUTPUT") : null;

      if (salesMapping?.accountId && receivablesMapping?.accountId) {
        const salesAccount = salesMapping.accountId;
        const receivablesAccount = receivablesMapping.accountId;
        const lines: Array<{ accountId: string; debit: string; credit: string; description: string }> = [];

        lines.push({
          accountId: salesAccount,
          debit: note.subtotal.toString(),
          credit: "0",
          description: `NC: ${isReturn ? "Devolución" : "Descuento"} de ingreso — ${note.reason}`,
        });

        if (Number(note.tax) > 0 && vatMapping?.accountId) {
          lines.push({
            accountId: vatMapping.accountId,
            debit: note.tax.toString(),
            credit: "0",
            description: `NC: Reversión de IVA — ${note.reason}`,
          });
        }

        lines.push({
          accountId: receivablesAccount,
          debit: "0",
          credit: note.total.toString(),
          description: `NC: Reducción de cuenta por cobrar — ${note.reason}`,
        });

        const entry = await createJournalEntry(tenantId, {
          description: `Nota de crédito electrónica: ${note.reason}`,
          sourceType: "SALE_CREDIT_NOTE",
          sourceId: creditNoteId,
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

    // Mark effects as applied (idempotency marker)
    await tx.salesCreditNote.update({
      where: { id: creditNoteId },
      data: {
        effectsApplied: true,
        effectsAppliedAt: new Date(),
        effectsAppliedByUserId: actorUserId,
      },
    });

    return {
      applied: true,
      alreadyApplied: false,
      inventoryRestored,
      customerBalanceAdjusted,
      journalEntryCreated,
    };
  }, { timeout: 20000 });
}

export async function syncCreditNoteStatusFromSriDocument(
  tenantId: string,
  creditNoteId: string,
): Promise<{ newStatus: string }> {
  const prisma = getPrismaClient();

  const note = await prisma.salesCreditNote.findFirst({
    where: { id: creditNoteId, tenantId },
    select: { id: true, sriDocumentId: true, status: true },
  });

  if (!note?.sriDocumentId) return { newStatus: note?.status ?? "DRAFT" };

  const sriDoc = await prisma.sriDocument.findFirst({
    where: { id: note.sriDocumentId, tenantId },
    select: { status: true },
  });

  if (!sriDoc) return { newStatus: note.status };

  const SRI_TO_CN_STATUS: Record<string, string> = {
    AUTHORIZED: "AUTHORIZED",
    REJECTED: "REJECTED",
    CANCELLED: "CANCELLED",
  };

  const newStatus = SRI_TO_CN_STATUS[sriDoc.status];
  if (newStatus && newStatus !== note.status) {
    await prisma.salesCreditNote.update({
      where: { id: creditNoteId },
      data: { status: newStatus as "AUTHORIZED" | "REJECTED" | "CANCELLED" },
    });
    return { newStatus };
  }

  return { newStatus: note.status };
}
