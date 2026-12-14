import "@/lib/security/server-only";
import { lockInventory, reserveOrder, inventoryDemand } from "./inventory-reservations";
import { getPrismaClient } from "@/lib/db/prisma";
import { Prisma, type CreditNoteType, type ProductTaxCategory } from "@prisma/client";
export class SalesDocumentError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
type Item = Record<string, unknown>;
type DocumentInput = {
  sourceSriDocumentId?: string; type?: CreditNoteType; reason?: string;
  customerName?: string; customerIdentification?: string; customerEmail?: string; customerAddress?: string;
  customerId?: string; warehouseId?: string; issueDate?: string; expectedDate?: string;
  sellerName?: string; status?: string; observation?: string;
  subtotal?: number; discount?: number; tax?: number; total?: number;
  items?: Item[]; reasons?: Item[];
};

export async function createSalesCreditNote(tenantId: string, userId: string, body: DocumentInput) {
  const prisma = getPrismaClient();
  const sourceSriDocId = body.sourceSriDocumentId;
  if (!sourceSriDocId) throw new SalesDocumentError("Factura de origen requerida.");
  if (!Array.isArray(body.items) || !body.items.length) throw new SalesDocumentError("Agregue al menos un ítem.");
  if (body.type && !["RETURN", "DISCOUNT", "BONUS", "ADJUSTMENT"].includes(body.type)) {
    throw new SalesDocumentError("Tipo de nota de crédito no válido.");
  }
  const amount = (value: unknown, positive = false) => {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || (positive && number <= 0)) {
      throw new SalesDocumentError("Cantidades e importes deben ser finitos y no negativos.");
    }
    return new Prisma.Decimal(number);
  };
  const newTotal = amount(body.total, true).toDecimalPlaces(2);
  const subtotal = amount(body.subtotal ?? 0).toDecimalPlaces(2);
  const tax = amount(body.tax ?? 0).toDecimalPlaces(2);
  if (!subtotal.add(tax).eq(newTotal)) throw new SalesDocumentError("El total no coincide con subtotal e impuestos.");
  const issueDate = body.issueDate ? new Date(body.issueDate) : new Date();
  if (!Number.isFinite(issueDate.getTime())) throw new SalesDocumentError("Fecha no válida.");

  return prisma.$transaction(async (tx) => {
    // Serialize both invoice limits and tenant numbering, including different invoices.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('sales-credit-note-number'))::text`;
    await tx.$queryRaw`SELECT "id" FROM "SriDocument" WHERE "id"=${sourceSriDocId} AND "tenantId"=${tenantId} FOR UPDATE`;
    const sourceDoc = await tx.sriDocument.findFirst({
      where: { id: sourceSriDocId, tenantId, status: "AUTHORIZED", documentType: "INVOICE" },
    });
    if (!sourceDoc) throw new SalesDocumentError("La factura de origen debe estar AUTORIZADA y pertenecer al tenant.");
    const saleId = sourceDoc.sourceType === "BASIC_SALE" ? sourceDoc.sourceId : null;
    type OriginalItem = { productId: string | null; code: string | null; name: string; quantity: number };
    let originalItems: OriginalItem[];
    if (saleId) {
      const sale = await tx.lightweightSale.findFirst({ where: { id: saleId, tenantId } });
      if (!sale || sale.status === "canceled") throw new SalesDocumentError("La venta de origen no está disponible.");
      const saleItems = await tx.lightweightSaleItem.findMany({
        where: { sale: { id: saleId, tenantId } },
        include: { product: { select: { id: true, tenantId: true, name: true, primaryCode: true } } },
      });
      originalItems = saleItems.map((item) => {
        if (item.product.tenantId !== tenantId) throw new SalesDocumentError("Producto de origen no válido.");
        return { productId: item.productId, code: item.product.primaryCode, name: item.product.name, quantity: item.quantity };
      });
    } else {
      const lines = await tx.sriDocumentLine.findMany({ where: { documentId: sourceDoc.id } });
      originalItems = lines.map((line) => ({ productId: null, code: line.itemCode, name: line.itemName, quantity: Number(line.quantity) }));
    }
    const keyOf = (item: { productId?: unknown; code?: unknown; productName?: unknown }) => {
      const candidates = originalItems.filter((original) => item.productId
        ? original.productId === item.productId
        : item.code ? original.code === item.code : original.name === item.productName);
      if (!candidates.length) throw new SalesDocumentError("El ítem no pertenece a la factura de origen.");
      const identities = new Set(candidates.map((original) => original.productId ?? original.code ?? original.name));
      if (identities.size > 1) throw new SalesDocumentError("Identifique el ítem mediante un código de producto inequívoco.");
      const first = candidates[0];
      // Never use a browser-supplied maxQuantity as an authority.
      return { key: first.productId ? `product:${first.productId}` : first.code ? `code:${first.code}` : `name:${first.name}`, first, candidates };
    };
    const existingNotes = await tx.salesCreditNote.findMany({
      where: { tenantId, sourceSriDocumentId: sourceSriDocId, status: { notIn: ["CANCELLED"] } },
      include: { items: true },
    });
    let creditedTotal = new Prisma.Decimal(0);
    const used = new Map<string, number>();
    for (const note of existingNotes) {
      creditedTotal = creditedTotal.add(note.total);
      for (const item of note.items) {
        const { key } = keyOf(item);
        used.set(key, (used.get(key) ?? 0) + Number(item.quantity));
      }
    }
    if (creditedTotal.add(newTotal).gt(sourceDoc.grandTotal)) {
      throw new SalesDocumentError("El total acumulado de notas de crédito excede el total de la factura.");
    }
    let linesTotal = new Prisma.Decimal(0);
    const items = body.items!.map((item) => {
      const { key, first, candidates } = keyOf(item);
      const quantity = amount(item.quantity, true).toNumber();
      const available = candidates.reduce((sum, original) => sum + original.quantity, 0) - (used.get(key) ?? 0);
      if (quantity > available) throw new SalesDocumentError("La cantidad excede la cantidad disponible para acreditar.");
      used.set(key, (used.get(key) ?? 0) + quantity);
      const unitPrice = amount(item.unitPrice);
      const discount = amount(item.discount ?? 0).toDecimalPlaces(2);
      const lineSubtotal = amount(item.subtotal).toDecimalPlaces(2);
      const taxRate = amount(item.taxRate ?? 0);
      const taxAmount = amount(item.tax ?? 0).toDecimalPlaces(2);
      const total = amount(item.total).toDecimalPlaces(2);
      if (!unitPrice.mul(quantity).sub(discount).toDecimalPlaces(2).eq(lineSubtotal)
        || !lineSubtotal.mul(taxRate).div(100).toDecimalPlaces(2).eq(taxAmount)
        || !lineSubtotal.add(taxAmount).eq(total)) throw new SalesDocumentError("Los importes del ítem no coinciden.");
      linesTotal = linesTotal.add(total);
      return {
        productId: first.productId, code: first.code, productName: first.name,
        description: typeof item.description === "string" ? item.description : null,
        quantity, unitPrice, discount, taxRate,
        taxCategory: (item.taxCategory as ProductTaxCategory) || null,
        taxAmount, subtotal: lineSubtotal, total, maxQuantity: available,
      };
    });
    if (!linesTotal.eq(newTotal)) throw new SalesDocumentError("El total no coincide con los ítems.");
    const lastNote = await tx.salesCreditNote.findFirst({ where: { tenantId }, orderBy: { number: "desc" }, select: { number: true } });
    const number = (lastNote?.number ?? 0) + 1;
    const note = await tx.salesCreditNote.create({
      data: {
        tenantId, number, saleId, sourceSriDocumentId: sourceSriDocId,
        creditNoteType: body.type ?? "RETURN", reason: body.reason?.trim() || "Devolución de mercadería",
        customerSnapshot: { name: sourceDoc.customerName, identification: sourceDoc.customerIdentification, email: sourceDoc.customerEmail },
        sourceDocumentSnapshot: { id: sourceDoc.id, accessKey: sourceDoc.accessKey, total: sourceDoc.grandTotal.toString() },
        issueDate, status: "DRAFT", subtotal, tax, total: newTotal,
        createdByUserId: userId, items: { create: items },
      },
    });
    return { ok: true, id: note.id, number };
  });
}

export async function createSalesDebitNote(tenantId: string, userId: string, body: DocumentInput) {
  const prisma = getPrismaClient();

  const sourceSriDocId = body.sourceSriDocumentId;
  if (!sourceSriDocId) {
    throw new SalesDocumentError("Factura de origen requerida.", 400);
  }

  const sourceDoc = await prisma.sriDocument.findFirst({
    where: { id: sourceSriDocId, tenantId: tenantId, status: "AUTHORIZED", documentType: "INVOICE" },
  });
  if (!sourceDoc) {
    throw new SalesDocumentError("La factura de origen debe estar AUTORIZADA y pertenecer al tenant.", 400);
  }

  const lastNote = await prisma.salesDebitNote.findFirst({
    where: { tenantId: tenantId },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const nextNumber = (lastNote?.number ?? 0) + 1;

  const reasons = (body.reasons ?? []).map((r: Record<string, unknown>) => ({
    description: r.description as string,
    amount: Number(r.amount),
    taxRate: Number(r.taxRate ?? 0),
    taxAmount: Number(r.tax ?? 0),
    total: Number(r.total ?? 0),
  }));

  const customerSnapshot = {
    name: body.customerName ?? "Consumidor Final",
    identification: body.customerIdentification ?? null,
    email: body.customerEmail ?? null,
    address: body.customerAddress ?? null,
  };

  const note = await prisma.salesDebitNote.create({
    data: {
      tenantId: tenantId,
      number: nextNumber,
      sourceSriDocumentId: sourceSriDocId,
      customerSnapshot,
      issueDate: body.issueDate ? new Date(body.issueDate) : new Date(),
      status: "DRAFT",
      tax: Number(body.tax ?? 0),
      total: Number(body.total ?? 0),
      createdByUserId: userId,
      reasons: { create: reasons },
    },
  });

  return { ok: true, id: note.id, number: nextNumber };
}

export async function createSalesOrder(tenantId: string, userId: string, body: DocumentInput) {
  const prisma = getPrismaClient();

  return prisma.$transaction(async tx => {
  await lockInventory(tx, tenantId);
  const lastOrder = await tx.salesOrder.findFirst({
    where: { tenantId: tenantId },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const nextNumber = (lastOrder?.number ?? 0) + 1;

  const items = (body.items ?? []).map((item: Record<string, unknown>) => ({
    productId: (item.productId as string) || null,
    code: (item.code as string) || null,
    productName: item.productName as string,
    description: (item.description as string) || null,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    discount: Number(item.discount ?? 0),
    taxRate: Number(item.taxRate ?? 0),
    taxCategory: (item.taxCategory as ProductTaxCategory) || null,
    subtotal: Number(item.subtotal),
    tax: Number(item.tax ?? 0),
    total: Number(item.total),
  }));

  let customerSnapshot = null;
  if (body.customerId) {
    const c = await tx.lightweightCustomer.findFirst({
      where: { id: body.customerId, tenantId: tenantId },
      select: { name: true, identification: true, email: true, phone: true, address: true },
    });
    if (c) customerSnapshot = c;
  }

  if (!items.length) throw new SalesDocumentError("Agrega productos al pedido.");
  if (items.some(item => !Number.isFinite(item.quantity) || item.quantity <= 0 || [item.unitPrice, item.discount, item.taxRate, item.subtotal, item.tax, item.total].some(value => !Number.isFinite(value) || value < 0))) throw new SalesDocumentError("Cantidades e importes de pedido inválidos.");
  // Preserve existing free-text draft lines; confirmation requires a real product.
  await inventoryDemand(tx, tenantId, items.filter(item => item.productId));
  if (body.customerId && !customerSnapshot) throw new SalesDocumentError("Cliente no disponible.");
  if (body.warehouseId && !await tx.inventoryWarehouse.findFirst({ where: { id: body.warehouseId, tenantId, active: true } })) throw new SalesDocumentError("Bodega no disponible.");
  const order = await tx.salesOrder.create({
    data: {
      tenantId: tenantId,
      number: nextNumber,
      customerId: body.customerId || null,
      customerSnapshot: customerSnapshot ?? undefined,
      warehouseId: body.warehouseId || null,
      issueDate: body.issueDate ? new Date(body.issueDate) : new Date(),
      expectedDate: body.expectedDate ? new Date(body.expectedDate) : null,
      sellerName: body.sellerName || null,
      status: body.status === "CONFIRMED" ? "CONFIRMED" : "DRAFT",
      observation: body.observation || null,
      subtotal: Number(body.subtotal ?? 0),
      discount: Number(body.discount ?? 0),
      tax: Number(body.tax ?? 0),
      total: Number(body.total ?? 0),
      createdByUserId: userId,
      items: { create: items },
    },
  });

  if (order.status === "CONFIRMED") await reserveOrder(tx, tenantId, order.id);
  return { ok: true, id: order.id, number: nextNumber };
  });
}

export async function transitionSalesOrder(tenantId: string, orderId: string, action: "confirm" | "cancel") {
  return getPrismaClient().$transaction(async tx => {
    await lockInventory(tx, tenantId);
    const order = await tx.salesOrder.findFirst({ where: { id: orderId, tenantId } });
    if (!order) throw new SalesDocumentError("Orden no encontrada", 404);
    if (action === "confirm" && order.status !== "DRAFT") throw new SalesDocumentError("Solo órdenes en borrador pueden confirmarse", 409);
    if (action === "cancel" && order.status === "CONVERTED") throw new SalesDocumentError("Orden ya convertida, no se puede cancelar", 409);
    if (action === "confirm") await reserveOrder(tx, tenantId, orderId);
    else await tx.inventoryReservation.deleteMany({ where: { tenantId, orderId } });
    const status = action === "confirm" ? "CONFIRMED" : "CANCELLED";
    await tx.salesOrder.update({ where: { id: orderId }, data: { status } });
    return { ok: true, status };
  });
}
