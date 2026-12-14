import "@/lib/security/server-only";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess } from "./tenant-operational-access";
import { ProductInputError } from "./inventory-product-input";
import { productErrorResponse } from "./inventory-product-errors";
export async function imageSession(write = false) {
  const user = await getCurrentUser();
  if (!user) throw new ProductInputError("Sesión requerida.", undefined, "AUTH_REQUIRED", 401);
  if (!hasPermission(user, write ? "erp:manage" : "erp:read")) throw new ProductInputError("Permiso insuficiente.", undefined, "FORBIDDEN", 403);
  const tenant = await getCurrentTenant(user);
  if (write) await requireTenantOperationalAccess(tenant.id);
  return tenant;
}
export async function imageHttp(action: () => Promise<Response>) {
  try { return await action(); } catch (error) {
    if (error instanceof ProductInputError) return Response.json({ message: error.message }, { status: error.status });
    // Storage and decoder errors must never expose filesystem paths.
    console.error("[product-images] operation failed", { name: error instanceof Error ? error.name : "unknown" });
    const safe = productErrorResponse(new ProductInputError("No se pudo procesar la fotografía. Verifica formato, dimensiones, tamaño y capacidad de almacenamiento."));
    return Response.json(safe.body, { status: safe.status });
  }
}
export async function imageForm(request: Request) {
  const limit = 25 * 1024 * 1024;
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) throw new ProductInputError("Se requiere multipart/form-data.");
  const reader = request.body?.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  if (reader) while (true) {
    const part = await reader.read(); if (part.done) break;
    size += part.value.length;
    if (size > limit) { await reader.cancel(); throw new ProductInputError("Carga máxima de 25 MB.", undefined, "TOO_LARGE", 413); }
    chunks.push(part.value);
  }
  const form = await new Response(Buffer.concat(chunks), { headers: { "Content-Type": request.headers.get("content-type")! } }).formData();
  return form.getAll("files").filter((file): file is File => file instanceof File);
}
