import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getReconciliationSummary } from "@/lib/core/accounting-reconciliation";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const sp = req.nextUrl.searchParams;
  const dateFrom = sp.get("dateFrom");
  const dateTo = sp.get("dateTo");
  try {
    if (dateTo) parseAccountingReportDate(dateTo, true);

    if (dateFrom) parseAccountingReportDate(dateFrom);
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new Error("La fecha inicial no puede superar la fecha final.");
    }

  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Fechas inválidas.",
    }, { status: 400 });
  }


  if (!dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: dateFrom, dateTo." }, { status: 400 });
  }

  const summary = await getReconciliationSummary(
    tenant.id,
    parseAccountingReportDate(dateFrom),
    parseAccountingReportDate(dateTo, true),
  );

  return NextResponse.json(summary);
}
