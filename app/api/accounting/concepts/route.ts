import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getCostExpenseConcepts, createCostExpenseConcept } from "@/lib/core/accounting-concepts";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const concepts = await getCostExpenseConcepts(tenant.id);
  return NextResponse.json(concepts);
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
  const { code, name, description, costAccountId, expenseAccountId } = body;

  if (!code?.trim() || !name?.trim()) {
    return NextResponse.json({ error: "Campos obligatorios: código y nombre." }, { status: 400 });
  }

  try {
    const concept = await createCostExpenseConcept(tenant.id, {
      code: code.trim(), name: name.trim(), description, costAccountId, expenseAccountId,
    });
    return NextResponse.json(concept, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al crear concepto.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
