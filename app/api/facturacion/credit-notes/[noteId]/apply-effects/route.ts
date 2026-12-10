import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { applyCreditNoteEffects, CreditNoteEffectsError } from "@/lib/core/credit-note-effects";

type Context = { params: Promise<{ noteId: string }> };

export async function POST(req: NextRequest, context: Context) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "pos:cancel")) {
    return NextResponse.json({ error: "No tiene permiso para aplicar efectos de notas de crédito." }, { status: 403 });
  }

  const { noteId } = await context.params;

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* empty body is fine */ }

  const returnInventory = body.returnInventory === true;

  try {
    const result = await applyCreditNoteEffects(tenant.id, noteId, user.id, { returnInventory });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CreditNoteEffectsError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
