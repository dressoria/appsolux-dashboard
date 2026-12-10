import { NextRequest, NextResponse } from "next/server";

import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";

type RouteParams = { params: Promise<{ jobId: string }> };

export async function GET(req: NextRequest, { params }: RouteParams) {
  const { tenant } = await requireDashboardSession();
  const { jobId } = await params;
  const prisma = getPrismaClient();

  const job = await prisma.salesSriSyncJob.findFirst({
    where: { id: jobId, tenantId: tenant.id },
    select: { id: true },
  });
  if (!job) {
    return NextResponse.json({ error: "Trabajo no encontrado." }, { status: 404 });
  }

  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize")) || 50));
  const outcome = sp.get("outcome") ?? undefined;

  const where: Record<string, unknown> = { jobId, tenantId: tenant.id };
  if (outcome && ["IMPORTED", "DUPLICATE", "REJECTED", "ERROR", "PENDING"].includes(outcome)) {
    where.outcome = outcome;
  }

  const [documents, total] = await Promise.all([
    prisma.salesSriSyncDocument.findMany({
      where,
      orderBy: { queryDate: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        accessKey: true,
        queryDate: true,
        outcome: true,
        sriStatus: true,
        reasonCode: true,
        reason: true,
        createdAt: true,
      },
    }),
    prisma.salesSriSyncDocument.count({ where }),
  ]);

  const accessKeys = documents.map((d) => d.accessKey);
  const linked = accessKeys.length > 0
    ? await prisma.externalSalesDocument.findMany({
        where: { tenantId: tenant.id, accessKey: { in: accessKeys } },
        select: { id: true, accessKey: true, documentType: true, documentNumber: true, customerName: true, total: true },
      })
    : [];
  const linkedMap = new Map(linked.map((d) => [d.accessKey, d]));

  const enriched = documents.map((doc) => {
    const ext = linkedMap.get(doc.accessKey);
    return {
      ...doc,
      externalDocument: ext
        ? { id: ext.id, documentType: ext.documentType, documentNumber: ext.documentNumber, customerName: ext.customerName, total: Number(ext.total) }
        : null,
    };
  });

  return NextResponse.json({
    ok: true,
    documents: enriched,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  });
}
