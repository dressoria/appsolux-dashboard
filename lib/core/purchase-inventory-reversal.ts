import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { updateBalance, syncLegacyStock } from "@/lib/core/inventory-stock";

export async function reversePurchaseInventory(
  tenantId: string,
  purchaseDocumentId: string,
  userId: string,
  warehouseId?: string,
) {
  const prisma = getPrismaClient();

  const purchase = await prisma.purchaseDocument.findFirst({
    where: {
      id: purchaseDocumentId,
      tenantId,
      documentType: "CREDIT_NOTE",
      status: { in: ["REGISTERED", "AUTHORIZED"] },
    },
    include: {
      items: {
        where: { productId: { not: null } },
        include: {
          product: {
            select: { id: true, type: true, trackInventory: true },
          },
        },
      },
    },
  });
  if (!purchase) return { reversed: false, reason: "Documento no encontrado o no es NC de compra." };

  const existing = await prisma.inventoryMovement.findFirst({
    where: { tenantId, sourceType: "PURCHASE_RETURN", sourceId: purchaseDocumentId },
  });
  if (existing) return { reversed: false, reason: "Ya se aplicó la devolución de inventario." };

  const inventoriableItems = purchase.items.filter(
    (item) => item.product && item.product.type !== "SERVICE" && item.product.trackInventory,
  );
  if (inventoriableItems.length === 0) {
    return { reversed: false, reason: "Sin ítems inventariables para devolver." };
  }

  const warehouse = warehouseId
    ? await prisma.inventoryWarehouse.findFirst({ where: { id: warehouseId, tenantId, active: true } })
    : await prisma.inventoryWarehouse.findFirst({ where: { tenantId, isDefault: true, active: true } });
  if (!warehouse) {
    return { reversed: false, reason: "No hay bodega destino disponible." };
  }

  const now = new Date();
  const ref = purchase.supplierDocumentNumber ?? purchaseDocumentId;

  await prisma.$transaction(async (tx) => {
    for (const item of inventoriableItems) {
      const qty = new Decimal(item.quantity);
      if (qty.isZero()) continue;

      const unitCost = item.unitPrice ? new Decimal(Number(item.unitPrice)) : null;

      await updateBalance(tx, tenantId, warehouse.id, item.productId!, qty.negated(), true);

      await tx.inventoryMovement.create({
        data: {
          tenantId,
          productId: item.productId!,
          warehouseId: warehouse.id,
          direction: "OUT",
          movementType: "PURCHASE_RETURN",
          quantity: qty,
          date: now,
          sourceType: "PURCHASE_RETURN",
          sourceId: purchaseDocumentId,
          unitCost,
          reference: `NC Compra ${ref}`,
          createdByUserId: userId,
        },
      });

      await syncLegacyStock(tx, tenantId, item.productId!);
    }
  });

  return { reversed: true, itemCount: inventoriableItems.length };
}
