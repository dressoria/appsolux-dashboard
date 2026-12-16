import "@/lib/security/server-only";
import { cookies, headers } from "next/headers";
import { getPrismaClient } from "@/lib/db/prisma";
import { isInternalAdmin } from "@/lib/auth/internal-admin";
import { SUPPORT_COOKIE, canSupportRequest } from "./admin-support-policy";
import { SupportSessionError } from "./admin-support-session";
import type { AppsoluxUser } from "@/types/user";
import type { AppsoluxTenant } from "@/types/tenant";
export async function resolveSupportUser(user: AppsoluxUser): Promise<AppsoluxUser> {
  const requestHeaders = await headers();
  // Browser support cannot extend API-key, internal-worker or mobile authority.
  if (requestHeaders.get("authorization")) return user;
  const id = (await cookies()).get(SUPPORT_COOKIE)?.value;
  if (!id) return user;
  if (!isInternalAdmin(user)) throw new SupportSessionError("La sesión de soporte no pertenece al usuario autenticado.", 403);
  const session = await getPrismaClient().adminSupportSession.findFirst({ where: { id, adminUserId: user.id, status: "ACTIVE", expiresAt: { gt: new Date() } }, include: { tenant: true } });
  const path = requestHeaders.get("x-facturom-path") ?? "";
  if (path.startsWith("/api/admin/support-sessions") || path === "/support/exit") return user;
  if (!session || session.tenant.status !== "active") throw new SupportSessionError("Sesión de soporte vencida, revocada o no disponible. Sal del modo soporte.", 403);
  if (!canSupportRequest(session.scope, path, requestHeaders.get("x-facturom-method") ?? "GET")) throw new SupportSessionError("Operación fuera del alcance de soporte.", 403);
  return { ...user, role: "support", permissions: ["dashboard:read", "erp:read", "erp:manage"], tenant: session.tenant as unknown as AppsoluxTenant,
    supportSession: { id, tenantId: session.tenantId, scope: session.scope, expiresAt: session.expiresAt.toISOString() } };
}
