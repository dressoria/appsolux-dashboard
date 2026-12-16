import "@/lib/security/server-only";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { gateModuleApiAccess } from "./capabilities";
import { requireTenantOperationalAccess } from "./tenant-operational-access";
export class ImportError extends Error { constructor(message: string, public status = 400) { super(message); } }
export async function importActor(module: "customers" | "suppliers" | "products", write = true) {
  const user = await getCurrentUser();
  if (!user) throw new ImportError("Sesión requerida.", 401);
  if (!hasPermission(user, write ? "erp:manage" : "erp:read")) throw new ImportError("Permisos insuficientes.", 403);
  const tenant = await getCurrentTenant(user);
  if (module === "suppliers") { const gate = await gateModuleApiAccess(tenant.id, "suppliers"); if (gate) throw new ImportError("El plan no permite administrar proveedores.", gate.status); }
  if (write) await requireTenantOperationalAccess(tenant.id);
  return { user, tenant };
}
export function importErrorResponse(error: unknown) {
  const known = error instanceof Error && !/prisma|postgres|password|secret|token|\/Users\/|ECONN|ENOTFOUND|ENOENT|SELECT|INSERT|UPDATE/i.test(error.message);
  const status = error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 400;
  return Response.json({ message: known ? (error as Error).message.slice(0, 400) : "No se pudo procesar la importación. Revisa el archivo y vuelve a previsualizar." }, { status });
}
