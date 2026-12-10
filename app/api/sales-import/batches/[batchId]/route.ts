import { NextRequest, NextResponse } from "next/server";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { deleteImportBatch } from "@/lib/core/sales-import";

type RouteParams = { params: Promise<{ batchId: string }> };

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos para eliminar importaciones." }, { status: 403 });
  }

  const { batchId } = await params;

  try {
    const result = await deleteImportBatch(tenant.id, batchId);
    return NextResponse.json({ ok: true, deleted: result.deleted });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Error al eliminar.",
      },
      { status: 400 },
    );
  }
}
