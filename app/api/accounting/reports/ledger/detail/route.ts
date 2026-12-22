import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getGeneralLedgerDetail } from "@/lib/core/accounting-reports";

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

  if (!accountId || !dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: accountId, dateFrom, dateTo." }, { status: 400 });
  }

  try {
    parseAccountingReportDate(dateFrom);
    parseAccountingReportDate(dateTo, true);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Fechas inválidas." }, { status: 400 });
  }

  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10));
  const pageSize = Math.min(200, Math.max(10, parseInt(sp.get("pageSize") ?? "50", 10)));

  const result = await getGeneralLedgerDetail(tenant.id, {
    accountId,
    dateFrom: parseAccountingReportDate(dateFrom),
    dateTo: parseAccountingReportDate(dateTo, true),
    sourceType: sp.get("sourceType") || undefined,
    projectId: sp.get("projectId") || undefined,
    costCenterId: sp.get("costCenterId") || undefined,
    search: sp.get("search") || undefined,
    page,
    pageSize,
  });

  return NextResponse.json(result);
}
