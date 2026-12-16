import { withSupportAudit } from "@/lib/core/support-route-audit";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getWarehouseById, updateWarehouse } from "@/lib/core/inventory-warehouses";

async function GETHandler(
  _req: NextRequest,
  { params }: { params: Promise<{ warehouseId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "advanced_inventory");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { warehouseId } = await params;
  const warehouse = await getWarehouseById(tenant.id, warehouseId);
  if (!warehouse) return NextResponse.json({ error: "Bodega no encontrada." }, { status: 404 });
  return NextResponse.json(warehouse);
}

async function PATCHHandler(
  req: NextRequest,
  { params }: { params: Promise<{ warehouseId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "advanced_inventory");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { warehouseId } = await params;
  const body = await req.json();
  const warehouse = await updateWarehouse(tenant.id, warehouseId, body);
  return NextResponse.json(warehouse);
}

export const GET = withSupportAudit(GETHandler);
export const PATCH = withSupportAudit(PATCHHandler);
