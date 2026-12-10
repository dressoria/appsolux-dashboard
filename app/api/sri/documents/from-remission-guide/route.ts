import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { startSriFlowFromRemissionGuide } from "@/lib/core/remission-guide-sri";

export async function POST(req: NextRequest) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ error: "No tiene permiso para emitir guías de remisión electrónicas." }, { status: 403 });
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }

  const b = body as Record<string, unknown>;
  const sriDocumentId = b?.sriDocumentId;
  if (typeof sriDocumentId !== "string" || !sriDocumentId.trim()) {
    return NextResponse.json({ error: "sriDocumentId es requerido." }, { status: 422 });
  }

  try {
    const result = await startSriFlowFromRemissionGuide({
      tenantId: tenant.id,
      sriDocumentId: sriDocumentId.trim(),
      requestedByUserId: user.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
