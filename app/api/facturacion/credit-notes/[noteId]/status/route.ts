import { NextRequest, NextResponse } from "next/server";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { syncCreditNoteStatusFromSriDocument } from "@/lib/core/credit-note-effects";

type Context = { params: Promise<{ noteId: string }> };

export async function GET(_req: NextRequest, context: Context) {
  const { tenant } = await requireDashboardSession();
  const { noteId } = await context.params;

  try {
    const result = await syncCreditNoteStatusFromSriDocument(tenant.id, noteId);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error interno.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
