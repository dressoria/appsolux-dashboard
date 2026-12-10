import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { startSriFlowFromCreditNote } from "@/lib/core/credit-note-sri";

type Context = { params: Promise<{ noteId: string }> };

export async function POST(_req: NextRequest, context: Context) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "pos:cancel")) {
    return NextResponse.json({ error: "No tiene permiso para emitir notas de crédito electrónicas." }, { status: 403 });
  }

  const { noteId } = await context.params;

  try {
    const result = await startSriFlowFromCreditNote({
      tenantId: tenant.id,
      creditNoteId: noteId,
      requestedByUserId: user.id,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
