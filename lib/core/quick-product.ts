import "@/lib/security/server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { createProduct } from "./inventory-products";
import { createMovementInTransaction } from "./inventory-movements";
import { ProductInputError, productNumber } from "./inventory-product-input";
import { requireTenantOperationalAccess } from "./tenant-operational-access";
import { getLimit } from "./plans";
export async function createCatalogProduct(tenantId: string, userId: string, input: Record<string, unknown>, key?: string, support?: { id: string; scope: string[] }) {
  await requireTenantOperationalAccess(tenantId);
  if (key && !/^[a-zA-Z0-9_-]{8,128}$/.test(key)) throw new ProductInputError("Identificador de operación inválido.");
  const fingerprint = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const initialStock = productNumber(input.initialStock, "initialStock", true);
  if (initialStock > 0 && support && !support.scope.includes("inventory")) throw new ProductInputError("El alcance de soporte no autoriza cargar existencias.", undefined, "FORBIDDEN", 403);
  const limit = await getLimit(tenantId, "products"), db = getPrismaClient();
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('catalog-products'))::text`;
    if (key) {
      const old = await tx.auditLog.findFirst({ where: { tenantId, userId, action: "catalog.product_created", entityType: "ProductRequest", entityId: key } });
      if (old) {
        const metadata = old.metadata as Prisma.JsonObject;
        if (metadata.fingerprint !== fingerprint) throw new ProductInputError("La operación ya se utilizó con otros datos.", undefined, "IDEMPOTENCY_CONFLICT", 409);
        return tx.lightweightProduct.findFirstOrThrow({ where: { id: String(metadata.productId), tenantId } });
      }
    }
    if (await tx.lightweightProduct.count({ where: { tenantId } }) >= limit) throw new ProductInputError("Has alcanzado el límite de productos del plan.", undefined, "PLAN_LIMIT_REACHED", 403);
    const product = await createProduct(tenantId, input, tx);
    if (initialStock > 0) {
      if (!product.trackInventory || product.type !== "PRODUCT") throw new ProductInputError("Un servicio o producto sin control no puede cargar existencias.");
      const warehouseId = typeof input.initialWarehouseId === "string" && input.initialWarehouseId ? input.initialWarehouseId : product.defaultWarehouseId;
      if (!warehouseId) throw new ProductInputError("Selecciona una bodega para las existencias iniciales.");
      await createMovementInTransaction(tx, tenantId, { productId: product.id, warehouseId, direction: "IN", quantity: new Prisma.Decimal(initialStock), movementType: "OPENING", date: new Date(), description: "Stock inicial al crear producto", sourceType: "product_creation", sourceId: product.id, createdByUserId: userId, unitCost: product.cost ?? undefined });
    }
    await tx.auditLog.create({ data: { tenantId, userId, action: "catalog.product_created", entityType: key ? "ProductRequest" : "Product", entityId: key ?? product.id, metadata: { fingerprint, productId: product.id, initialStock, supportSessionId: support?.id ?? null } } });
    return tx.lightweightProduct.findFirstOrThrow({ where: { id: product.id, tenantId } });
  }, { timeout: 30000 });
}
