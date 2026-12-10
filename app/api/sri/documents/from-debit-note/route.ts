import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { startSriFlowFromDebitNote } from "@/lib/core/debit-note-sri";

export async function POST(req: NextRequest) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "pos:cancel")) {
    return NextResponse.json({ error: "No tiene permiso para emitir notas de débito electrónicas." }, { status: 403 });
  }

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Body inválido." }, { status: 400 });
  }

  const debitNoteId = (body as Record<string, unknown>)?.debitNoteId;
  if (typeof debitNoteId !== "string" || !debitNoteId.trim()) {
    return NextResponse.json({ error: "debitNoteId es requerido." }, { status: 422 });
  }

  try {
    const result = await startSriFlowFromDebitNote({
      tenantId: tenant.id,
      debitNoteId: debitNoteId.trim(),
      requestedByUserId: user.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
