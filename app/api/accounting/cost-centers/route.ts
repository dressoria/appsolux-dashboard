import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getCostCenters, createCostCenter } from "@/lib/core/accounting-cost-centers";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const centers = await getCostCenters(tenant.id);
  return NextResponse.json(centers);
}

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
  const { code, name, description, type, parentId } = body;

  if (!code || !name) {
    return NextResponse.json({ error: "Campos obligatorios: code, name." }, { status: 400 });
  }

  const center = await createCostCenter(tenant.id, { code, name, description, type, parentId });
  return NextResponse.json(center);
}
