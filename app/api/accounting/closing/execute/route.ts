import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { executeClosing } from "@/lib/core/accounting-closing";

export async function POST(req: NextRequest) {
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

  const body = await req.json();
  const { year } = body;

  if (!Number.isInteger(year) || year < 1900 || year > 9999) {
    return NextResponse.json({ error: "Año requerido." }, { status: 400 });
  }

  try {
    const result = await executeClosing(tenant.id, year, user.id);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al ejecutar cierre";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
