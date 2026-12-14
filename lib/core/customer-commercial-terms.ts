import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { ProductInputError } from "./inventory-product-input";
export function normalizeCustomerTerms(body: Record<string, unknown>) {
  const flags = ["dispatchWithoutAdvance", "prepaymentRequired", "commercialBlocked"] as const;
  for (const key of flags) if (typeof body[key] !== "boolean") throw new ProductInputError("Condiciones comerciales inválidas.");
  const days = body.creditTermsDays == null || body.creditTermsDays === "" ? null : Number(body.creditTermsDays);
  const limit = body.creditLimit == null || body.creditLimit === "" ? null : Number(body.creditLimit);
  if (days !== null && (!Number.isInteger(days) || days < 0 || days > 3650)) throw new ProductInputError("Plazo de crédito inválido.");
  if (limit !== null && (!Number.isFinite(limit) || limit < 0 || limit > 9999999999.99)) throw new ProductInputError("Límite de crédito inválido.");
  if (body.prepaymentRequired && body.dispatchWithoutAdvance) throw new ProductInputError("El despacho sin anticipo no puede requerir pago anticipado.");
  if (!body.prepaymentRequired && !body.dispatchWithoutAdvance) throw new ProductInputError("Autoriza explícitamente el despacho sin anticipo para desactivar el pago anticipado.");
  return { dispatchWithoutAdvance: body.dispatchWithoutAdvance as boolean, prepaymentRequired: body.prepaymentRequired as boolean, commercialBlocked: body.commercialBlocked as boolean, creditTermsDays: days, creditLimit: limit };
}
export async function updateCustomerTerms(tenantId: string, customerId: string, userId: string, body: Record<string, unknown>) {
  const data = normalizeCustomerTerms(body);
  return getPrismaClient().$transaction(async tx => {
    const before = await tx.lightweightCustomer.findFirst({ where: { id: customerId, tenantId } });
    if (!before) throw new ProductInputError("Cliente no encontrado.", undefined, "NOT_FOUND", 404);
    const result = await tx.lightweightCustomer.update({ where: { id: customerId, tenantId }, data });
    await tx.auditLog.create({ data: { tenantId, userId, action: "customer.commercial_terms_updated", entityType: "Customer", entityId: customerId, metadata: { before: { dispatchWithoutAdvance: before.dispatchWithoutAdvance, prepaymentRequired: before.prepaymentRequired, creditLimit: before.creditLimit?.toString() ?? null, creditTermsDays: before.creditTermsDays, customerType: before.customerType, commercialBlocked: before.commercialBlocked }, after: data } } });
    return result;
  });
}
