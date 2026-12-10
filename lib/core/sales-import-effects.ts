import "@/lib/security/server-only";

import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";

export class SalesImportEffectsError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export type EffectsOptions = {
  warehouseId?: string;
  applyInventory?: boolean;
  applyReceivables?: boolean;
  applyCollections?: boolean;
  applyAccounting?: boolean;
  actorUserId: string;
};

export type EffectsResult = {
  inventory: boolean;
  receivables: boolean;
  collections: boolean;
  accounting: boolean;
  warnings: string[];
};

export async function applyImportDocumentEffects(
  tenantId: string,
  documentId: string,
  options: EffectsOptions,
): Promise<EffectsResult> {
  const prisma = getPrismaClient();
  const warnings: string[] = [];

  const result: EffectsResult = {
    inventory: false,
    receivables: false,
    collections: false,
    accounting: false,
    warnings,
  };

  const doc = await prisma.externalSalesDocument.findFirst({
    where: { id: documentId, tenantId },
    include: { items: true },
  });

  if (!doc) {
    throw new SalesImportEffectsError("Documento no encontrado.");
  }

  if (doc.effectsApplied) {
    return result;
  }

  if (doc.importMode !== "MIGRATION") {
    throw new SalesImportEffectsError(
      "Solo se pueden aplicar efectos a documentos importados en modo migración.",
    );
  }

  if (doc.status !== "IMPORTED") {
    throw new SalesImportEffectsError(
      "Solo se pueden aplicar efectos a documentos en estado IMPORTED.",
    );
  }

  await prisma.$transaction(
    async (tx) => {
      // ── Inventory ──────────────────────────────────────────────────────
      if (options.applyInventory) {
        const warehouseId = await resolveWarehouse(tx, tenantId, options.warehouseId);
        if (!warehouseId) {
          warnings.push("No se encontró bodega; inventario omitido.");
        } else {
          for (const item of doc.items) {
            if (!item.productId) continue;
            try {
              const qty = Number(item.quantity);
              if (qty <= 0) continue;

              const product = await tx.lightweightProduct.findFirst({
                where: { id: item.productId, tenantId },
                select: { id: true, stock: true, trackInventory: true },
              });
              if (!product) {
                warnings.push(`Producto ${item.productCode ?? item.productId} no encontrado; inventario omitido para esta línea.`);
                continue;
              }

              await tx.lightweightProduct.update({
                where: { id: product.id },
                data: { stock: { decrement: Math.round(qty) } },
              });

              await tx.lightweightStockMovement.create({
                data: {
                  tenantId,
                  productId: product.id,
                  type: "sale",
                  quantity: -Math.round(qty),
                },
              });

              const advancedBalance = await tx.inventoryStockBalance.findUnique({
                where: { tenantId_warehouseId_productId: { tenantId, warehouseId, productId: product.id } },
              });
              if (advancedBalance) {
                await tx.inventoryStockBalance.update({
                  where: { id: advancedBalance.id },
                  data: { quantity: { decrement: new Prisma.Decimal(qty) } },
                });

                await tx.inventoryMovement.create({
                  data: {
                    tenantId,
                    productId: product.id,
                    warehouseId,
                    direction: "OUT",
                    quantity: new Prisma.Decimal(qty),
                    movementType: "SALE",
                    date: doc.issueDate,
                    reference: doc.documentNumber,
                    description: `Importación migración: ${doc.documentNumber}`,
                    sourceType: "EXTERNAL_IMPORT",
                    sourceId: doc.id,
                    createdByUserId: options.actorUserId,
                  },
                });
              }
            } catch (invErr) {
              const msg = invErr instanceof Error ? invErr.message : "error desconocido";
              warnings.push(`Inventario producto ${item.productCode ?? item.productId}: ${msg}`);
            }
          }
          result.inventory = true;
        }
      }

      // ── Receivables ────────────────────────────────────────────────────
      if (options.applyReceivables && doc.documentType === "INVOICE") {
        const existingObligation = await tx.treasuryObligation.findFirst({
          where: {
            tenantId,
            type: "RECEIVABLE",
            externalReference: `IMPORT:${doc.id}`,
          },
          select: { id: true },
        });

        if (!existingObligation) {
          const total = new Prisma.Decimal(Number(doc.total));

          const obligation = await tx.treasuryObligation.create({
            data: {
              tenantId,
              type: "RECEIVABLE",
              customerId: doc.customerId ?? undefined,
              documentType: "IMPORTED_CUSTOMER_OBLIGATION",
              documentNumber: doc.documentNumber,
              issueDate: doc.issueDate,
              dueDate: doc.issueDate,
              originalAmount: total,
              paidAmount: options.applyCollections ? total : new Prisma.Decimal(0),
              balance: options.applyCollections ? new Prisma.Decimal(0) : total,
              status: options.applyCollections ? "PAID" : "OPEN",
              externalReference: `IMPORT:${doc.id}`,
              createdByUserId: options.actorUserId,
            },
          });

          result.receivables = true;

          // ── Collections ──────────────────────────────────────────────
          if (options.applyCollections) {
            const treasuryAccount = await tx.treasuryAccount.findFirst({
              where: { tenantId, active: true, defaultAccount: true },
              select: { id: true },
            });
            if (!treasuryAccount) {
              warnings.push("No se encontró cuenta de tesorería por defecto; cobro omitido.");
            } else {
              await tx.treasuryMovement.create({
                data: {
                  tenantId,
                  accountId: treasuryAccount.id,
                  obligationId: obligation.id,
                  movementType: "SALE_COLLECTION",
                  direction: "IN",
                  amount: total,
                  date: doc.issueDate,
                  description: `Cobro histórico importado: ${doc.documentNumber}`,
                  sourceType: "OBLIGATION",
                  sourceId: obligation.id,
                  status: "CONFIRMED",
                  createdByUserId: options.actorUserId,
                },
              });
              result.collections = true;
            }
          }
        } else {
          warnings.push("Obligación de cartera ya existe; CxC omitida.");
        }
      }

      // ── Accounting ─────────────────────────────────────────────────────
      if (options.applyAccounting) {
        const settings = await tx.accountingSettings.findUnique({
          where: { tenantId },
          select: { autoPostingEnabled: true },
        });

        if (!settings?.autoPostingEnabled) {
          warnings.push("Contabilidad automática no habilitada; asiento omitido.");
        } else {
          const entryDate = doc.issueDate;
          const period = await tx.accountingPeriod.findFirst({
            where: {
              tenantId,
              startDate: { lte: entryDate },
              endDate: { gte: entryDate },
            },
            select: { id: true, status: true },
          });

          if (period && period.status !== "OPEN") {
            warnings.push(`Período contable cerrado para ${entryDate.toISOString().slice(0, 10)}; asiento omitido.`);
          } else {
            const sourceType = doc.documentType === "CREDIT_NOTE" ? "CREDIT_NOTE" : "SALE";

            const existingEntry = await tx.accountingJournalEntry.findFirst({
              where: { tenantId, sourceType, sourceId: doc.id },
              select: { id: true },
            });

            if (existingEntry) {
              warnings.push("Asiento contable ya existe para este documento.");
            } else {
              const salesMapping = await tx.accountingAccountMapping.findFirst({
                where: { tenantId, key: "SALES_TAXABLE" },
                select: { accountId: true },
              });
              const receivableMapping = await tx.accountingAccountMapping.findFirst({
                where: { tenantId, key: "CUSTOMER_RECEIVABLE_LOCAL" },
                select: { accountId: true },
              });

              if (!salesMapping || !receivableMapping) {
                warnings.push("Cuentas contables de ventas/CxC no configuradas; asiento omitido.");
              } else {
                const total = new Prisma.Decimal(Number(doc.total));
                const subtotal = new Prisma.Decimal(Number(doc.subtotal));
                const tax = total.sub(subtotal);

                await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;

                const last = await tx.accountingJournalEntry.findFirst({
                  where: { tenantId, number: { gte: "ASICOM-", lt: "ASICON" } },
                  orderBy: { number: "desc" },
                  select: { number: true },
                });
                let seq = 1;
                if (last) {
                  const parts = last.number.split("-");
                  const num = parseInt(parts[parts.length - 1], 10);
                  if (!isNaN(num)) seq = num + 1;
                }
                const entryNumber = `ASICOM-${String(seq).padStart(9, "0")}`;

                const lines: Prisma.AccountingJournalLineCreateManyInput[] = [
                  {
                    tenantId,
                    entryId: "",
                    accountId: receivableMapping.accountId,
                    description: `CxC importación ${doc.documentNumber}`,
                    debit: total,
                    credit: new Prisma.Decimal(0),
                  },
                  {
                    tenantId,
                    entryId: "",
                    accountId: salesMapping.accountId,
                    description: `Venta importada ${doc.documentNumber}`,
                    debit: new Prisma.Decimal(0),
                    credit: subtotal,
                  },
                ];

                if (tax.greaterThan(0)) {
                  const vatMapping = await tx.accountingAccountMapping.findFirst({
                    where: { tenantId, key: "VAT_OUTPUT" },
                    select: { accountId: true },
                  });
                  if (vatMapping) {
                    lines.push({
                      tenantId,
                      entryId: "",
                      accountId: vatMapping.accountId,
                      description: `IVA venta importada ${doc.documentNumber}`,
                      debit: new Prisma.Decimal(0),
                      credit: tax,
                    });
                  } else {
                    lines[1].credit = total;
                    warnings.push("Cuenta IVA no configurada; impuesto incluido en ventas.");
                  }
                }

                const entry = await tx.accountingJournalEntry.create({
                  data: {
                    tenantId,
                    number: entryNumber,
                    date: entryDate,
                    description: `Importación migración: ${doc.documentNumber}`,
                    sourceType,
                    sourceId: doc.id,
                    status: "DRAFT",
                    totalDebit: total,
                    totalCredit: total,
                    createdByUserId: options.actorUserId,
                  },
                });

                await tx.accountingJournalLine.createMany({
                  data: lines.map((l) => ({ ...l, entryId: entry.id })),
                });

                result.accounting = true;
              }
            }
          }
        }
      }

      // ── Mark applied ───────────────────────────────────────────────────
      await tx.externalSalesDocument.update({
        where: { id: documentId },
        data: { effectsApplied: true },
      });
    },
    { timeout: 15000 },
  );

  return result;
}

export type BatchEffectsResult = {
  processed: number;
  succeeded: number;
  failed: number;
  inventoryApplied: number;
  receivablesApplied: number;
  collectionsApplied: number;
  accountingApplied: number;
  warnings: string[];
  errors: string[];
};

export async function applyBatchEffects(
  tenantId: string,
  batchId: string,
  options: EffectsOptions,
): Promise<BatchEffectsResult> {
  const prisma = getPrismaClient();

  const docs = await prisma.externalSalesDocument.findMany({
    where: { tenantId, importBatchId: batchId, effectsApplied: false, importMode: "MIGRATION" },
    select: { id: true },
  });

  const aggregate: BatchEffectsResult = {
    processed: 0,
    succeeded: 0,
    failed: 0,
    inventoryApplied: 0,
    receivablesApplied: 0,
    collectionsApplied: 0,
    accountingApplied: 0,
    warnings: [],
    errors: [],
  };

  for (const doc of docs) {
    aggregate.processed++;
    try {
      const r = await applyImportDocumentEffects(tenantId, doc.id, options);
      aggregate.succeeded++;
      if (r.inventory) aggregate.inventoryApplied++;
      if (r.receivables) aggregate.receivablesApplied++;
      if (r.collections) aggregate.collectionsApplied++;
      if (r.accounting) aggregate.accountingApplied++;
      aggregate.warnings.push(...r.warnings);
    } catch (err) {
      aggregate.failed++;
      aggregate.errors.push(
        `Doc ${doc.id}: ${err instanceof Error ? err.message : "error desconocido"}`,
      );
    }
  }

  return aggregate;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function resolveWarehouse(
  tx: Prisma.TransactionClient,
  tenantId: string,
  warehouseId?: string,
): Promise<string | null> {
  if (warehouseId) {
    const wh = await tx.inventoryWarehouse.findFirst({
      where: { id: warehouseId, tenantId, active: true },
      select: { id: true },
    });
    if (wh) return wh.id;
  }

  const defaultWh = await tx.inventoryWarehouse.findFirst({
    where: { tenantId, isDefault: true, active: true },
    select: { id: true },
  });
  if (defaultWh) return defaultWh.id;

  const anyWh = await tx.inventoryWarehouse.findFirst({
    where: { tenantId, active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return anyWh?.id ?? null;
}
