import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { hasPermission } from "@/lib/auth/permissions";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { initializeEcuadorCatalog, previewInitialization } from "@/lib/core/accounting-initialization";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const { ECUADOR_NIIF_ACCOUNTS } = await import("@/lib/core/accounting-ecuador-seed");
  const preview = await previewInitialization(tenant.id, ECUADOR_NIIF_ACCOUNTS);
  return NextResponse.json(preview);
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:manage")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  try {
    await requireTenantOperationalAccess(tenant.id);
  } catch (error) {
    const response = getOperationalAccessErrorResponse(error);
    if (response) return NextResponse.json(response.body, { status: response.status });
    throw error;
  }
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const { ECUADOR_NIIF_ACCOUNTS, DEFAULT_ACCOUNT_MAPPINGS } = await import(
    "@/lib/core/accounting-ecuador-seed"
  );

  const result = await initializeEcuadorCatalog(
    tenant.id,
    user.id,
    ECUADOR_NIIF_ACCOUNTS,
    DEFAULT_ACCOUNT_MAPPINGS,
  );

  return NextResponse.json(result);
}
