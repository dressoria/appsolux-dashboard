import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { requestResendEmail } from "@/lib/core/sri-email-delivery";

type RouteParams = { params: Promise<{ documentId: string }> };

export async function POST(_req: NextRequest, { params }: RouteParams) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (!hasPermission(user, "pos:cancel")) {
    return NextResponse.json({ error: "No tiene permiso para reenviar comprobantes." }, { status: 403 });
  }

  const tenant = await getCurrentTenant(user);
  const { documentId } = await params;

  const result = await requestResendEmail({ tenantId: tenant.id, documentId });

  if (result.delivered) {
    return NextResponse.json({ ok: true, to: result.to });
  }
  return NextResponse.json({ ok: false, error: result.reason }, { status: 422 });
}
