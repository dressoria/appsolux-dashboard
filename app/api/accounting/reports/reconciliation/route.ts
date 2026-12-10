import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getReconciliationSummary } from "@/lib/core/accounting-reconciliation";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const sp = req.nextUrl.searchParams;
  const dateFrom = sp.get("dateFrom");
  const dateTo = sp.get("dateTo");

  if (!dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: dateFrom, dateTo." }, { status: 400 });
  }

  const summary = await getReconciliationSummary(
    tenant.id,
    new Date(dateFrom),
    new Date(dateTo),
  );

  return NextResponse.json(summary);
}
