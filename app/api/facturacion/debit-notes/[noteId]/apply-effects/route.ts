import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { applyDebitNoteEffects, DebitNoteEffectsError } from "@/lib/core/debit-note-effects";

type Context = { params: Promise<{ noteId: string }> };

export async function POST(_req: NextRequest, context: Context) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "pos:cancel")) {
    return NextResponse.json({ error: "No tiene permiso para aplicar efectos de notas de débito." }, { status: 403 });
  }

  const { noteId } = await context.params;

  try {
    const result = await applyDebitNoteEffects(tenant.id, noteId, user.id);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DebitNoteEffectsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
