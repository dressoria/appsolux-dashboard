import { NextRequest, NextResponse } from "next/server";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { applyBatchEffects } from "@/lib/core/sales-import-effects";

type RouteParams = { params: Promise<{ batchId: string }> };

export async function POST(req: NextRequest, { params }: RouteParams) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos." }, { status: 403 });
  }

  const { batchId } = await params;

  let body: {
    warehouseId?: string;
    applyInventory?: boolean;
    applyReceivables?: boolean;
    applyCollections?: boolean;
    applyAccounting?: boolean;
  } = {};

  try {
    body = await req.json();
  } catch {
    // Use defaults
  }

  try {
    const result = await applyBatchEffects(tenant.id, batchId, {
      warehouseId: body.warehouseId,
      applyInventory: body.applyInventory ?? true,
      applyReceivables: body.applyReceivables ?? true,
      applyCollections: body.applyCollections ?? true,
      applyAccounting: body.applyAccounting ?? true,
      actorUserId: user.id,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error al aplicar efectos." },
      { status: 400 },
    );
  }
}
