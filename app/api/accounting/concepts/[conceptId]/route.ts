import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { updateCostExpenseConcept } from "@/lib/core/accounting-concepts";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ conceptId: string }> },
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
  const { conceptId } = await params;

  const body = await req.json();
  try {
    const concept = await updateCostExpenseConcept(tenant.id, conceptId, body);
    return NextResponse.json(concept);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al actualizar concepto.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
