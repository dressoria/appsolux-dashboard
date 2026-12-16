import "@/lib/security/server-only";
import { NextRequest, NextResponse } from "next/server";
import { getPrismaClient } from "@/lib/db/prisma";
import { SUPPORT_COOKIE, canSupportRequest, supportRouteScope } from "./admin-support-policy";
export async function supportBoundary(request: NextRequest, identity?: { clerkUserId: string | null }): Promise<NextResponse | null> {
  const id = request.cookies.get(SUPPORT_COOKIE)?.value, path = request.nextUrl.pathname;
  if (!id || path.startsWith("/_next") || path.startsWith("/api/admin/support-sessions") || path === "/support/exit" || /^\/(sign-in|sign-out|api\/auth)(\/|$)/.test(path)) return null;
  try {
    const session = await getPrismaClient().adminSupportSession.findFirst({ where: { id, status: "ACTIVE", expiresAt: { gt: new Date() } }, include: { tenant: { select: { status: true } }, adminUser: { select: { id: true, clerkUserId: true, status: true } } } });
    let identityMatches = false;
    if (session && identity) identityMatches = !!identity.clerkUserId && session.adminUser.clerkUserId === identity.clerkUserId;
    else if (session) {
      const token = request.cookies.get("appsolux_session")?.value;
      if (token) { const { readSessionToken } = await import("@/lib/auth/session"); identityMatches = readSessionToken(token)?.userId === session.adminUserId; }
    }
    let allowed = identityMatches && !!session && session.adminUser.status === "active" && session.tenant.status === "active" && canSupportRequest(session.scope, path, request.method) && !request.headers.get("authorization");
    if (allowed && request.method !== "GET" && request.headers.get("content-type")?.includes("application/json")) {
      const { boundedJson } = await import("./tabular-file");
      const { rejectAuthority } = await import("@/lib/integration-api/errors");
      const { validateReferences } = await import("@/lib/integration-api/references");
      try { const body = await boundedJson(request.clone(), 5 * 1024 * 1024); rejectAuthority(body); await validateReferences(session!.tenantId, body); }
      catch { allowed = false; }
    }
    if (allowed) { const { rejectAuthority } = await import("@/lib/integration-api/errors"); try { rejectAuthority(Object.fromEntries(request.nextUrl.searchParams)); } catch { allowed = false; } }
    if (session) await getPrismaClient().adminSupportAuditEntry.create({ data: { sessionId: id, adminEmail: session.adminEmail, tenantId: session.tenantId, operation: `${request.method} ${path.replace(/\/[a-z0-9]{20,}/gi, '/:id')}`.slice(0, 300), result: allowed ? "authorized_request" : "denied", details: { scope: supportRouteScope(path, request.method) } } });
    if (!allowed) return path.startsWith("/api/") ? NextResponse.json({ message: "Operación no autorizada durante el modo soporte. Sal del soporte para continuar." }, { status: 403 }) : NextResponse.redirect(new URL("/support/exit", request.url));
  } catch { return NextResponse.json({ message: "No se pudo validar la sesión de soporte." }, { status: 503 }); }
  return null;
}
