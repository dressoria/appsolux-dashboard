import "@/lib/security/server-only";
import { Prisma } from "@prisma/client";
type Tx = Prisma.TransactionClient;
export async function lockInventory(tx: Tx, tenantId: string) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('inventory-availability'))::text`;
}
export async function inventoryDemand(tx: Tx, tenantId: string, items: { productId: string | null; quantity: Prisma.Decimal | number }[]) {
  const demand = new Map<string, Prisma.Decimal>();
  const add = (id: string, qty: Prisma.Decimal) => demand.set(id, (demand.get(id) ?? new Prisma.Decimal(0)).add(qty));
  for (const item of items) {
    const qty = new Prisma.Decimal(item.quantity);
    if (!qty.isFinite() || qty.lte(0)) throw new Error("Cantidad de pedido inválida.");
    if (!item.productId) throw new Error("Cada línea de pedido debe identificar un producto.");
    const product = await tx.lightweightProduct.findFirst({ where: { id: item.productId, tenantId, isActive: true }, include: { comboItems: { include: { componentProduct: true } } } });
    if (!product) throw new Error("Producto de pedido no disponible.");
    if (product.type === "COMBO") {
      if (!product.comboItems.length) throw new Error("Combo sin componentes.");
      for (const component of product.comboItems) {
        if (component.componentProduct.tenantId !== tenantId || !component.componentProduct.isActive || component.componentProduct.type === "COMBO") throw new Error("Componente de combo no válido.");
        if (component.componentProduct.trackInventory) add(component.componentProductId, qty.mul(component.quantity));
      }
    } else if (product.trackInventory && product.type !== "SERVICE") add(product.id, qty);
  }
  return demand;
}
export async function reserveOrder(tx: Tx, tenantId: string, orderId: string) {
  await lockInventory(tx, tenantId);
  const order = await tx.salesOrder.findFirstOrThrow({ where: { id: orderId, tenantId }, include: { items: true } });
  const demand = await inventoryDemand(tx, tenantId, order.items);
  const warehouse = await tx.inventoryWarehouse.findFirst({ where: { tenantId, active: true, ...(order.warehouseId ? { id: order.warehouseId } : { isDefault: true }) } });
  if (demand.size && !warehouse) throw new Error("Configura una bodega activa para reservar existencias.");
  const minutes = Number(process.env.SALES_ORDER_RESERVATION_MINUTES ?? 30);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10080) throw new Error("Vigencia de reservas inválida.");
  const expiresAt = new Date(Date.now() + minutes * 60000);
  if (warehouse) for (const [productId, quantity] of demand) {
    const balance = await tx.inventoryStockBalance.findUnique({ where: { tenantId_warehouseId_productId: { tenantId, warehouseId: warehouse.id, productId } } });
    const reserved = await tx.inventoryReservation.aggregate({ where: { tenantId, warehouseId: warehouse.id, productId, expiresAt: { gt: new Date() } }, _sum: { quantity: true } });
    if (!balance || balance.quantity.sub(reserved._sum.quantity ?? 0).lt(quantity)) throw new Error("Stock disponible insuficiente para confirmar el pedido.");
    await tx.inventoryReservation.create({ data: { tenantId, orderId, warehouseId: warehouse.id, productId, quantity, expiresAt } });
  }
  await tx.salesOrder.update({ where: { id: orderId }, data: { warehouseId: warehouse?.id ?? null, reservationExpiresAt: expiresAt } });
}
export async function consumeOrderReservation(tx: Tx, input: { tenantId: string; sourceOrderId: string; customerId?: string; warehouseId?: string; items: { productId: string; quantity: number }[] }) {
  await lockInventory(tx, input.tenantId);
  const order = await tx.salesOrder.findFirst({ where: { id: input.sourceOrderId, tenantId: input.tenantId }, include: { items: true } });
  if (!order || order.status !== "CONFIRMED" || order.convertedSaleId) throw new Error("La orden debe estar confirmada y pendiente de conversión.");
  if (order.reservationExpiresAt && order.reservationExpiresAt <= new Date()) throw new Error("La reserva venció. Cancela la orden y confirma un nuevo pedido.");
  if (order.customerId !== (input.customerId ?? null) || order.warehouseId !== (input.warehouseId ?? null)) throw new Error("Cliente y bodega deben coincidir con la orden.");
  const grouped = (items: { productId: string | null; quantity: number | Prisma.Decimal }[]) => {
    const map = new Map<string, number>();
    for (const i of items) map.set(i.productId ?? "", (map.get(i.productId ?? "") ?? 0) + Number(i.quantity));
    return [...map].sort(([a], [b]) => a.localeCompare(b));
  };
  if (JSON.stringify(grouped(input.items)) !== JSON.stringify(grouped(order.items))) throw new Error("Los productos y cantidades deben coincidir con la orden.");
  if (order.reservationExpiresAt) {
    const demand = await inventoryDemand(tx, input.tenantId, order.items);
    const reservations = await tx.inventoryReservation.findMany({ where: { tenantId: input.tenantId, orderId: order.id } });
    if (demand.size !== reservations.length || reservations.some(r => !demand.get(r.productId)?.eq(r.quantity) || r.warehouseId !== order.warehouseId)) throw new Error("La composición o el control de inventario cambió. Confirma un nuevo pedido.");
  }
  // Removal and the eventual stock deduction commit together; rollback restores it.
  await tx.inventoryReservation.deleteMany({ where: { tenantId: input.tenantId, orderId: order.id } });
  return order;
}
