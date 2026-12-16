import { withSupportAudit } from "@/lib/core/support-route-audit";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getTransfers, createTransfer } from "@/lib/core/inventory-transfers";

async function GETHandler(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "advanced_inventory");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const url = req.nextUrl;
  const result = await getTransfers(tenant.id, {
    status: url.searchParams.get("status") ?? undefined,
    skip: Number(url.searchParams.get("skip") ?? 0),
    take: Number(url.searchParams.get("take") ?? 50),
  });
  return NextResponse.json(result);
}

async function POSTHandler(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "advanced_inventory");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const body = await req.json();
  if (!body.sourceWarehouseId || !body.destinationWarehouseId || !Array.isArray(body.items)) {
    return NextResponse.json({ error: "Datos incompletos." }, { status: 400 });
  }

  const transfer = await createTransfer(tenant.id, { ...body, userId: user.id });
  return NextResponse.json(transfer, { status: 201 });
}

export const GET = withSupportAudit(GETHandler);
export const POST = withSupportAudit(POSTHandler);
