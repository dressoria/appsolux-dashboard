import { prepareTreasuryIntegration, integratePurchase, cancelTreasurySource } from "@/lib/core/treasury/integration";
import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import type {
  PurchaseDocumentType,
  PurchaseDocumentStatus,
  PurchaseDocumentOrigin,
  DeductibilityStatus,
} from "@prisma/client";
import { updateBalance, syncLegacyStock } from "@/lib/core/inventory-stock";
import { postPurchaseJournal } from "@/lib/core/treasury/accounting";

export type CreatePurchaseDocumentInput = {
  tenantId: string;
  createdByUserId: string;
  treasuryAccountId?: string;
  supplierId?: string | null;
  documentType?: PurchaseDocumentType;
  supplierDocumentNumber?: string | null;
  accessKey?: string | null;
  authorizationNumber?: string | null;
  issueDate?: Date | null;
  authorizationDate?: Date | null;
  subtotal0?: number;
  subtotal15?: number;
  subtotalNoTax?: number;
  subtotalExempt?: number;
  discountTotal?: number;
  iceTotal?: number;
  ivaTotal?: number;
  total?: number;
  paymentMethod?: string | null;
  paymentTermDays?: number | null;
  dueDate?: Date | null;
  status?: PurchaseDocumentStatus;
  origin?: PurchaseDocumentOrigin;
  accountingCategoryId?: string | null;
  taxSupportCode?: string | null;
  purchaseType?: "MERCHANDISE" | "EXPENSE_SERVICE" | null;
  sriPaymentCode?: string | null;
  accountingCostCenterId?: string | null;
  accountingProjectId?: string | null;
  tipAmount?: number;
  supplierName?: string | null;
  supplierIdentification?: string | null;
  notes?: string | null;
  items?: Array<{
    productId?: string | null;
    xmlProductCode?: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    discountAmount?: number;
    taxRate?: number;
  }>;
  payments?: Array<{
    method: string;
    amount: number;
    notes?: string | null;
  }>;
};

function computeLineAmounts(item: {
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  taxRate?: number;
}) {
  const subtotal =
    item.quantity * item.unitPrice - (item.discountAmount ?? 0);
  const taxRate = item.taxRate ?? 0;
  const taxAmount = subtotal * (taxRate / 100);
  const total = subtotal + taxAmount;
  return { subtotal, taxAmount, total };
}

export async function createPurchaseDocument(input: CreatePurchaseDocumentInput) {
  const prisma = getPrismaClient();

  if (input.accessKey) {
    const existing = await prisma.purchaseDocument.findFirst({
      where: { tenantId: input.tenantId, accessKey: input.accessKey },
      select: { id: true },
    });
    if (existing) {
      throw new Error("DUPLICATE_ACCESS_KEY: Este documento ya está registrado.");
    }
  }

  const itemsData = (input.items ?? []).map((item) => {
    const { subtotal, taxAmount, total } = computeLineAmounts(item);
    return {
      productId: item.productId ?? undefined,
      xmlProductCode: item.xmlProductCode ?? undefined,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount ?? 0,
      subtotal,
      taxRate: item.taxRate ?? 0,
      taxAmount,
      total,
    };
  });

  const treasury = (input.origin ?? "MANUAL") === "MANUAL" ? await prepareTreasuryIntegration(input.tenantId, input.createdByUserId, input.treasuryAccountId) : null;
  return prisma.$transaction(async (tx) => {
  const document = await tx.purchaseDocument.create({
    data: {
      tenantId: input.tenantId,
      createdByUserId: input.createdByUserId,
      supplierId: input.supplierId ?? undefined,
      documentType: input.documentType ?? "INVOICE",
      supplierDocumentNumber: input.supplierDocumentNumber,
      accessKey: input.accessKey,
      authorizationNumber: input.authorizationNumber,
      issueDate: input.issueDate,
      authorizationDate: input.authorizationDate,
      subtotal0: input.subtotal0 ?? 0,
      subtotal15: input.subtotal15 ?? 0,
      subtotalNoTax: input.subtotalNoTax ?? 0,
      subtotalExempt: input.subtotalExempt ?? 0,
      discountTotal: input.discountTotal ?? 0,
      iceTotal: input.iceTotal ?? 0,
      ivaTotal: input.ivaTotal ?? 0,
      total: input.total ?? 0,
      paymentMethod: input.paymentMethod,
      paymentTermDays: input.paymentTermDays,
      dueDate: input.dueDate,
      status: input.status ?? "REGISTERED",
      origin: input.origin ?? "MANUAL",
      accountingCategoryId: input.accountingCategoryId ?? undefined,
      supplierName: input.supplierName,
      supplierIdentification: input.supplierIdentification,
      taxSupportCode: input.taxSupportCode,
      purchaseType: input.purchaseType ?? undefined,
      sriPaymentCode: input.sriPaymentCode,
      accountingCostCenterId: input.accountingCostCenterId ?? undefined,
      accountingProjectId: input.accountingProjectId ?? undefined,
      tipAmount: input.tipAmount ?? 0,
      notes: input.notes,
      items: itemsData.length > 0 ? { create: itemsData } : undefined,
      payments:
        input.payments && input.payments.length > 0
          ? { create: input.payments }
          : undefined,
    },
    include: { items: true, payments: true, supplier: true },
  });
  if (treasury) await integratePurchase(tx, treasury, document.id);
  if ((input.origin ?? "MANUAL") === "MANUAL") {
    try {
      await postPurchaseJournal(tx, { tenantId: input.tenantId, userId: input.createdByUserId }, document.id);
    } catch {
      // Auto-posting failure must not block purchase registration
    }
  }
  return document;
  });
}

export async function listPurchaseDocuments(
  tenantId: string,
  options: {
    q?: string;
    from?: string;
    to?: string;
    documentType?: string;
    status?: string;
    origin?: string;
    categoryId?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const prisma = getPrismaClient();
  const page = options.page ?? 1;
  const pageSize = options.pageSize ?? 25;

  const where: Record<string, unknown> = { tenantId };

  if (options.q) {
    where.OR = [
      { supplierName: { contains: options.q, mode: "insensitive" } },
      { supplierIdentification: { contains: options.q, mode: "insensitive" } },
      { supplierDocumentNumber: { contains: options.q, mode: "insensitive" } },
      { accessKey: { contains: options.q, mode: "insensitive" } },
    ];
  }
  if (options.from || options.to) {
    where.issueDate = {
      ...(options.from ? { gte: new Date(options.from) } : {}),
      ...(options.to ? { lte: new Date(options.to + "T23:59:59.999Z") } : {}),
    };
  }
  if (options.documentType) where.documentType = options.documentType;
  if (options.status) where.status = options.status;
  if (options.origin) where.origin = options.origin;
  if (options.categoryId) where.accountingCategoryId = options.categoryId;

  const [items, total] = await Promise.all([
    prisma.purchaseDocument.findMany({
      where: where as never,
      include: {
        supplier: { select: { name: true, identification: true } },
        accountingCategory: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.purchaseDocument.count({ where: where as never }),
  ]);

  return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function getPurchaseDocumentById(tenantId: string, id: string) {
  const prisma = getPrismaClient();
  return prisma.purchaseDocument.findFirst({
    where: { id, tenantId },
    include: {
      supplier: true,
      items: { include: { product: { select: { name: true, primaryCode: true } } } },
      payments: true,
      accountingCategory: true,
      receipts: { select: { id: true, status: true, receivedAt: true } },
    },
  });
}

export async function updatePurchaseDocumentDeductibility(
  tenantId: string,
  id: string,
  status: DeductibilityStatus,
  reason?: string | null,
) {
  const prisma = getPrismaClient();
  return prisma.purchaseDocument.updateMany({
    where: { id, tenantId },
    data: { deductibilityStatus: status, deductibilityReason: reason },
  });
}

export async function updatePurchaseDocumentCategory(
  tenantId: string,
  id: string,
  categoryId: string | null,
) {
  const prisma = getPrismaClient();
  return prisma.purchaseDocument.updateMany({
    where: { id, tenantId },
    data: { accountingCategoryId: categoryId },
  });
}

export async function cancelPurchaseDocument(tenantId: string, id: string, actorUserId?: string) {
  const prisma = getPrismaClient();
  const treasury = await prepareTreasuryIntegration(tenantId, actorUserId);
  return prisma.$transaction(async (tx) => {
  await tx.$queryRaw`SELECT "id" FROM "PurchaseDocument" WHERE "id"=${id} AND "tenantId"=${tenantId} FOR UPDATE`;
  if (treasury) await cancelTreasurySource(tx, treasury, "PURCHASE", id);
  return tx.purchaseDocument.updateMany({
    where: { id, tenantId, status: { not: "CANCELLED" } },
    data: { status: "CANCELLED" },
  });
  });
}

export async function listAccountingCategories(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.purchaseAccountingCategory.findMany({
    where: { tenantId, isActive: true },
    orderBy: { name: "asc" },
  });
}

export async function getPurchaseConsolidatedTotals(
  tenantId: string,
  options: { from?: string; to?: string } = {},
) {
  const prisma = getPrismaClient();
  const where: Record<string, unknown> = { tenantId, status: { not: "CANCELLED" } };
  if (options.from || options.to) {
    where.issueDate = {
      ...(options.from ? { gte: new Date(options.from) } : {}),
      ...(options.to ? { lte: new Date(options.to + "T23:59:59.999Z") } : {}),
    };
  }
  const agg = await prisma.purchaseDocument.aggregate({
    where: where as never,
    _count: true,
    _sum: {
      subtotal0: true,
      subtotal15: true,
      ivaTotal: true,
      total: true,
    },
  });
  const byOrigin = await prisma.purchaseDocument.groupBy({
    by: ["origin"],
    where: where as never,
    _count: true,
    _sum: { total: true },
  });
  return {
    count: agg._count,
    subtotal0: Number(agg._sum.subtotal0 ?? 0),
    subtotal15: Number(agg._sum.subtotal15 ?? 0),
    ivaTotal: Number(agg._sum.ivaTotal ?? 0),
    total: Number(agg._sum.total ?? 0),
    byOrigin: byOrigin.map((g) => ({
      origin: g.origin,
      count: g._count,
      total: Number(g._sum.total ?? 0),
    })),
  };
}

export async function createAccountingCategory(tenantId: string, name: string) {
  const prisma = getPrismaClient();
  return prisma.purchaseAccountingCategory.create({
    data: { tenantId, name },
  });
}

export async function confirmPurchaseReceipt(
  tenantId: string,
  receiptId: string,
  userId?: string,
) {
  const prisma = getPrismaClient();
  const receipt = await prisma.purchaseReceipt.findFirst({
    where: { id: receiptId, tenantId, status: "DRAFT" },
    include: {
      items: {
        include: {
          product: { select: { id: true, cost: true, stock: true, type: true, trackInventory: true } },
        },
      },
      purchaseDocument: {
        select: {
          items: { select: { productId: true, unitPrice: true, quantity: true } },
        },
      },
    },
  });
  if (!receipt) throw new Error("Recepción no encontrada o ya procesada.");

  const warehouseId = receipt.warehouseId;
  if (!warehouseId) throw new Error("La recepción debe tener una bodega destino asignada.");

  const warehouse = await prisma.inventoryWarehouse.findFirst({
    where: { id: warehouseId, tenantId, active: true },
  });
  if (!warehouse) throw new Error("La bodega destino no existe o no está activa.");

  const docItemCosts = new Map<string, number>();
  if (receipt.purchaseDocument?.items) {
    for (const di of receipt.purchaseDocument.items) {
      if (di.productId) docItemCosts.set(di.productId, Number(di.unitPrice));
    }
  }

  const actorUserId = userId ?? "system";
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    for (const item of receipt.items) {
      const qty = new Decimal(Number(item.quantityReceived));
      if (qty.isZero()) continue;

      const product = item.product;
      const isInventoriable = product.type !== "SERVICE" && product.trackInventory;
      const itemUnitCost = docItemCosts.get(item.productId);
      const unitCost = itemUnitCost != null ? new Decimal(itemUnitCost) : null;

      if (isInventoriable) {
        const existing = await tx.inventoryMovement.findFirst({
          where: {
            tenantId,
            sourceType: "PURCHASE_RECEIPT",
            sourceId: receiptId,
            warehouseId,
            productId: item.productId,
          },
        });
        if (!existing) {
          await updateBalance(tx, tenantId, warehouseId, item.productId, qty, true);

          await tx.inventoryMovement.create({
            data: {
              tenantId,
              productId: item.productId,
              warehouseId,
              direction: "IN",
              movementType: "PURCHASE_RECEIPT",
              quantity: qty,
              date: now,
              sourceType: "PURCHASE_RECEIPT",
              sourceId: receiptId,
              unitCost,
              createdByUserId: actorUserId,
            },
          });

          await syncLegacyStock(tx, tenantId, item.productId);
        }

        if (unitCost && unitCost.greaterThan(0)) {
          const currentCost = product.cost ? new Decimal(product.cost.toString()) : new Decimal(0);
          const currentStock = product.stock ?? 0;
          const newQty = Number(qty);
          const totalQty = currentStock + newQty;
          const newAvgCost = totalQty > 0
            ? currentCost.mul(currentStock).add(unitCost.mul(newQty)).div(totalQty)
            : unitCost;
          await tx.lightweightProduct.update({
            where: { id: item.productId },
            data: { cost: newAvgCost },
          });
        }
      } else {
        await tx.lightweightProduct.update({
          where: { id: item.productId },
          data: { stock: { increment: Number(qty) } },
        });
      }
    }

    await tx.purchaseReceipt.update({
      where: { id: receiptId },
      data: { status: "CONFIRMED", receivedAt: now },
    });
  });

  return { ok: true };
}
