import { NextRequest, NextResponse } from "next/server";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";

type RouteParams = { params: Promise<{ batchId: string }> };

const FORMULA_PREFIXES = new Set(["=", "+", "-", "@", "\t", "\r"]);

function sanitizeCsvCell(value: string): string {
  if (value.length > 0 && FORMULA_PREFIXES.has(value[0])) {
    return `'${value}`;
  }
  return value;
}

function escapeCsvField(value: string): string {
  const safe = sanitizeCsvCell(value);
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos." }, { status: 403 });
  }
  const { batchId } = await params;
  const prisma = getPrismaClient();

  const batch = await prisma.salesImportBatch.findFirst({
    where: { id: batchId, tenantId: tenant.id },
    select: {
      id: true,
      fileName: true,
      status: true,
      errorMessages: true,
      importedSales: true,
      skippedSales: true,
      createdAt: true,
    },
  });

  if (!batch) {
    return NextResponse.json({ ok: false, error: "Lote no encontrado." }, { status: 404 });
  }

  const rawErrors = Array.isArray(batch.errorMessages) ? (batch.errorMessages as unknown[]) : [];
  if (rawErrors.length === 0) {
    return NextResponse.json({ ok: false, error: "Este lote no tiene errores registrados." }, { status: 404 });
  }

  const header = "Serie,Error";
  const lines = rawErrors.map((err) => {
    if (typeof err === "object" && err !== null && "serie" in err && "message" in err) {
      const e = err as { serie: string; message: string };
      return [e.serie, e.message].map(escapeCsvField).join(",");
    }
    return ["", String(err)].map(escapeCsvField).join(",");
  });
  const csv = [header, ...lines].join("\n");

  const safeName = batch.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="errores-${safeName}-${batch.id.slice(0, 8)}.csv"`,
    },
  });
}
