import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { updateCustomerTerms } from "@/lib/core/customer-commercial-terms";
import { ProductInputError } from "@/lib/core/inventory-product-input";
export async function PATCH(request: Request, context: { params: Promise<{ customerId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "Sesión requerida." }, { status: 401 });
  if (user.role !== "owner" && user.role !== "admin") return Response.json({ message: "Autorización administrativa requerida." }, { status: 403 });
  const tenant = await getCurrentTenant(user), { customerId } = await context.params;
  try {
    await requireTenantOperationalAccess(tenant.id);
    const raw = await request.text(); if (raw.length > 8192) return Response.json({ message: "Solicitud demasiado grande." }, { status: 413 });
    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ProductInputError("Condiciones inválidas.");
    await updateCustomerTerms(tenant.id, customerId, user.id, body);
    return Response.json({ ok: true });
  } catch (error) { return Response.json({ message: error instanceof ProductInputError ? error.message : "No se pudieron actualizar las condiciones." }, { status: error instanceof ProductInputError ? error.status : 400 }); }
}
