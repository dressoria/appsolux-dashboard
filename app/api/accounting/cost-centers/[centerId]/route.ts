import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getCostCenterById, updateCostCenter } from "@/lib/core/accounting-cost-centers";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ centerId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { centerId } = await params;

  const center = await getCostCenterById(tenant.id, centerId);
  if (!center) return NextResponse.json({ error: "Centro de costo no encontrado." }, { status: 404 });
  return NextResponse.json(center);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ centerId: string }> },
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
  const { centerId } = await params;

  const body = await req.json();
  try {
    const center = await updateCostCenter(tenant.id, centerId, body);
    return NextResponse.json(center);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al actualizar.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
