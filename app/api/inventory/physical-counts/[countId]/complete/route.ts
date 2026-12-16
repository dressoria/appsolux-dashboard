import { withSupportAudit } from "@/lib/core/support-route-audit";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { completePhysicalCount } from "@/lib/core/inventory-physical-counts";
import { getAllowNegativeStock } from "@/lib/core/inventory-settings";

async function POSTHandler(
  _req: Request,
  { params }: { params: Promise<{ countId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "advanced_inventory");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { countId } = await params;

  const allowNeg = await getAllowNegativeStock(tenant.id);
  const result = await completePhysicalCount(tenant.id, countId, user.id, allowNeg);
  return NextResponse.json(result);
}

export const POST = withSupportAudit(POSTHandler);
