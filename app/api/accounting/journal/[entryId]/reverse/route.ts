import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { reverseJournalEntry, getJournalEntryById } from "@/lib/core/accounting-journal";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:manage")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  try {
    await requireTenantOperationalAccess(tenant.id);
  } catch (error) {
    const response = getOperationalAccessErrorResponse(error);
    if (response) return NextResponse.json(response.body, { status: response.status });
    throw error;
  }
  const { entryId } = await params;
  const original = await getJournalEntryById(tenant.id, entryId);

  if (!original) {
    return NextResponse.json({ error: "Asiento no encontrado." }, { status: 404 });
  }

  if (original.sourceType !== "MANUAL") {
    return NextResponse.json({
      error: "Los asientos automáticos deben reversarse desde la operación que los originó.",
    }, { status: 409 });
  }

  const body = await req.json().catch(() => null);

  const reason = typeof body?.reason === "string"
    ? body.reason.trim()
    : "";

  if (!reason || reason.length > 500) {
    return NextResponse.json({
      error: "Indica un motivo de reversión de hasta 500 caracteres.",
    }, { status: 400 });
  }

  const rawDate = body?.date;

  if (typeof rawDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return NextResponse.json({
      error: "Fecha contable inválida.",
    }, { status: 400 });
  }

  const reversalDate = new Date(rawDate);

  if (!Number.isFinite(reversalDate.getTime()) ||
      reversalDate.toISOString().slice(0, 10) !== rawDate) {
    return NextResponse.json({
      error: "Fecha contable inválida.",
    }, { status: 400 });
  }

  if (!Number.isFinite(reversalDate.getTime()) ||
      reversalDate.getTime() < original.date.getTime()) {
    return NextResponse.json({
      error: "La fecha de reversión no puede ser anterior al asiento original.",
    }, { status: 400 });
  }

  try {
    const reversal = await reverseJournalEntry(tenant.id, entryId, user.id, reversalDate, undefined, reason);
    return NextResponse.json(reversal);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al reversar";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
