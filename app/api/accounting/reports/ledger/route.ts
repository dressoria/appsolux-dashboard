import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getGeneralLedger } from "@/lib/core/accounting-reports";
import { getAccountById } from "@/lib/core/accounting-accounts";
import { getActivePlan } from "@/lib/core/accounting-plan";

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
  const accountId = sp.get("accountId");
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


  if (!accountId || !dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: accountId, dateFrom, dateTo." }, { status: 400 });
  }

  const plan = await getActivePlan(tenant.id);
  const account = await getAccountById(tenant.id, accountId);

  if (!plan || !account || account.planId !== plan.id) {
    return NextResponse.json({
      error: "Cuenta contable no encontrada.",
    }, { status: 404 });
  }

  const rows = await getGeneralLedger(tenant.id, {
    accountId,
    dateFrom: parseAccountingReportDate(dateFrom),
    dateTo: parseAccountingReportDate(dateTo, true),
  });

  return NextResponse.json(rows);
}
