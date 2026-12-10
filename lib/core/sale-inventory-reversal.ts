import "@/lib/security/server-only";
import type { Prisma } from "@prisma/client";

type StockProduct = {
  tenantId: string;
  type: string;
  trackInventory: boolean;
};
type SaleInventorySnapshot = {
  id: string;
  warehouseId?: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    product: StockProduct & {
      comboItems: Array<{
        componentProductId: string;
        quantity: number;
        componentProduct: StockProduct;
      }>;
    };
  }>;
};

type ReversalSource = {
  tenantId: string;
  actorUserId: string;
  sourceType: "SALE_CANCEL" | "SRI_CANCELLATION";
  sourceId: string;
};

/** Call inside the sale cancellation transaction, after locking its sale row. */
export async function reverseSaleInventory(
  tx: Prisma.TransactionClient,
  sale: SaleInventorySnapshot,
  source: ReversalSource,
) {
  const { tenantId, actorUserId, sourceType, sourceId } = source;
  // These movements preserve quantities, components and warehouses as sold.
  // Use the same history for both stock systems even if the combo was edited.
  const originals = await tx.inventoryMovement.findMany({
    where: {
      tenantId, sourceType: "SALE", sourceId: sale.id, direction: "OUT",
      movementType: { in: ["SALE", "COMBO_CONSUMPTION"] },
    },
    select: { productId: true, warehouseId: true, quantity: true },
  });
  const restore = new Map<string, { productId: string; warehouseId: string; quantity: number }>();
  const add = (productId: string, warehouseId: string, quantity: number) => {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new Error("Cantidad de inventario original no válida.");
    const key = JSON.stringify([warehouseId, productId]);
    const total = (restore.get(key)?.quantity ?? 0) + quantity;
    if (!Number.isSafeInteger(total)) throw new Error("Cantidad de inventario original no válida.");
    restore.set(key, { productId, warehouseId, quantity: total });
  };
  if (originals.length) {
    for (const movement of originals) add(movement.productId, movement.warehouseId, Number(movement.quantity));
  } else {
    // Legacy sales lack per-sale warehouse movements. This fallback uses the
    // recorded sale warehouse before the current default; history is untouched.
    const quantities = new Map<string, number>();
    const accumulate = (productId: string, quantity: number) => quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
    for (const item of sale.items) {
      if (item.product.tenantId !== tenantId) throw new Error("Producto fuera de esta empresa.");
      if (item.product.type === "PRODUCT" && item.product.trackInventory) accumulate(item.productId, item.quantity);
      if (item.product.type === "COMBO") {
        for (const component of item.product.comboItems) {
          if (component.componentProduct.tenantId !== tenantId) throw new Error("Componente fuera de esta empresa.");
          if (component.componentProduct.type === "PRODUCT" && component.componentProduct.trackInventory) {
            accumulate(component.componentProductId, component.quantity * item.quantity);
          }
        }
      }
    }
    if (quantities.size) {
      const warehouse = sale.warehouseId
        ? await tx.inventoryWarehouse.findFirst({ where: { id: sale.warehouseId, tenantId }, select: { id: true } })
        : await tx.inventoryWarehouse.findFirst({ where: { tenantId, isDefault: true, active: true }, select: { id: true } });
      if (!warehouse) throw new Error("Configura una bodega de esta empresa para restaurar el inventario.");
      for (const [productId, quantity] of quantities) add(productId, warehouse.id, quantity);
    }
  }
  // Validate all references before any writes. Failures still propagate to the
  // enclosing transaction so stock, financial and accounting changes roll back.
  for (const productId of new Set([...restore.values()].map((row) => row.productId))) {
    const product = await tx.lightweightProduct.findFirst({ where: { id: productId, tenantId }, select: { id: true } });
    if (!product) throw new Error("Producto original fuera de esta empresa o no disponible.");
  }
  for (const warehouseId of new Set([...restore.values()].map((row) => row.warehouseId))) {
    const warehouse = await tx.inventoryWarehouse.findFirst({ where: { id: warehouseId, tenantId }, select: { id: true } });
    if (!warehouse) throw new Error("Bodega original fuera de esta empresa o no disponible.");
  }
  for (const { productId, warehouseId, quantity } of restore.values()) {
    await tx.lightweightProduct.update({ where: { id: productId, tenantId }, data: { stock: { increment: quantity } } });
    await tx.lightweightStockMovement.create({ data: { tenantId, productId, type: "sale_return", quantity } });
    await tx.inventoryMovement.create({ data: {
      tenantId, productId, warehouseId, direction: "IN", movementType: "SALE_RETURN", quantity,
      date: new Date(), sourceType, sourceId, createdByUserId: actorUserId,
    } });
    await tx.inventoryStockBalance.upsert({
      where: { tenantId_warehouseId_productId: { tenantId, warehouseId, productId } },
      create: { tenantId, productId, warehouseId, quantity },
      update: { quantity: { increment: quantity } },
    });
  }
}
