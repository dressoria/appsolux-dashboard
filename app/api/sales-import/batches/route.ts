import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";

import { hasPermission } from "@/lib/auth/permissions";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";

export async function GET(request: NextRequest) {
  const { user, tenant } = await requireDashboardSession();

  if (!hasPermission(user, "erp:manage")) {
    return NextResponse.json({ ok: false, error: "No tiene permisos." }, { status: 403 });
  }
  const prisma = getPrismaClient();

  const sp = request.nextUrl.searchParams;
  const status = sp.get("status") ?? undefined;
  const importMode = sp.get("importMode") ?? undefined;
  const from = sp.get("from");
  const to = sp.get("to");

  const where: Prisma.SalesImportBatchWhereInput = { tenantId: tenant.id };

  if (status) {
    where.status = status as Prisma.SalesImportBatchWhereInput["status"];
  }
  if (importMode) {
    where.importMode = importMode as Prisma.SalesImportBatchWhereInput["importMode"];
  }
  if (from || to) {
    where.createdAt = {};
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      (where.createdAt as Prisma.DateTimeFilter).gte = new Date(`${from}T00:00:00-05:00`);
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      (where.createdAt as Prisma.DateTimeFilter).lte = new Date(`${to}T23:59:59.999-05:00`);
    }
  }

  const batches = await prisma.salesImportBatch.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      createdBy: { select: { name: true } },
    },
  });

  return NextResponse.json({
    ok: true,
    batches: batches.map((b) => ({
      id: b.id,
      fileName: b.fileName,
      sourceType: b.sourceType,
      importMode: b.importMode,
      status: b.status,
      warehouseId: b.warehouseId,
      totalDocuments: b.totalDocuments,
      totalRows: b.totalRows,
      validRows: b.validRows,
      warningRows: b.warningRows,
      errorRows: b.errorRows,
      importedSales: b.importedSales,
      skippedSales: b.skippedSales,
      totalAmount: b.totalAmount.toString(),
      hasErrors: Array.isArray(b.errorMessages) && (b.errorMessages as unknown[]).length > 0,
      createdAt: b.createdAt.toISOString(),
      completedAt: b.completedAt?.toISOString() ?? null,
      createdByName: b.createdBy.name,
    })),
  });
}
