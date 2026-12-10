import type { Prisma } from "@prisma/client";
import { createSalesDebitNote, SalesDocumentError } from "@/lib/core/sales-documents";
import { NextRequest, NextResponse } from "next/server";

import { getPrismaClient } from "@/lib/db/prisma";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

export async function GET(request: NextRequest) {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();
  const url = request.nextUrl;

  const search = (url.searchParams.get("q") ?? "").trim();
  const status = url.searchParams.get("status") ?? "";
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const page = Math.max(1, Number(url.searchParams.get("page") ?? "1"));
  const perPageRaw = Number(url.searchParams.get("perPage") ?? "10");
  const perPage = [10, 20, 50, 100].includes(perPageRaw) ? perPageRaw : 10;

  const where: Prisma.SalesDebitNoteWhereInput = { tenantId: tenant.id };
  if (status && ["DRAFT", "PENDING_SRI", "AUTHORIZED", "REJECTED", "CANCELLED"].includes(status)) {
    where.status = status as Prisma.SalesDebitNoteWhereInput["status"];
  }
  if (from) {
    const fromDate = new Date(`${from}T00:00:00.000-05:00`);
    if (!isNaN(fromDate.getTime())) where.issueDate = { ...(where.issueDate as object ?? {}), gte: fromDate };
  }
  if (to) {
    const toDate = new Date(`${to}T23:59:59.999-05:00`);
    if (!isNaN(toDate.getTime())) where.issueDate = { ...(where.issueDate as object ?? {}), lte: toDate };
  }

  const [notes, total] = await Promise.all([
    prisma.salesDebitNote.findMany({
      where: where,
      include: {
        sourceSriDocument: {
          select: {
            customerName: true,
            customerIdentification: true,
            sequentialNumber: true,
            establishment: { select: { code: true } },
            issuePoint: { select: { code: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: perPage,
      skip: (page - 1) * perPage,
    }),
    prisma.salesDebitNote.count({ where: where }),
  ]);

  const sriDocIds = notes.map((n) => n.sriDocumentId).filter(Boolean) as string[];
  const sriDocs = sriDocIds.length > 0
    ? await prisma.sriDocument.findMany({
        where: { id: { in: sriDocIds } },
        select: { id: true, status: true, emailStatus: true },
      })
    : [];
  const sriDocMap = new Map(sriDocs.map((d) => [d.id, d]));

  return NextResponse.json({
    ok: true,
    notes: notes.map((n) => {
      const snap = (n.customerSnapshot ?? {}) as Record<string, string | null>;
      const src = n.sourceSriDocument;
      const srcNum = src.sequentialNumber
        ? `${src.establishment?.code ?? "???"}-${src.issuePoint?.code ?? "???"}-${String(src.sequentialNumber).padStart(9, "0")}`
        : null;
      const sriDoc = n.sriDocumentId ? sriDocMap.get(n.sriDocumentId) : null;
      return {
        id: n.id,
        number: n.number,
        issueDate: n.issueDate.toISOString(),
        customerName: snap.name ?? src.customerName ?? "—",
        customerIdentification: snap.identification ?? src.customerIdentification ?? null,
        total: n.total.toString(),
        status: n.status,
        sourceInvoiceNumber: srcNum,
        sriDocumentId: n.sriDocumentId ?? null,
        sriStatus: sriDoc?.status ?? null,
        sriEmailStatus: sriDoc?.emailStatus ?? null,
      };
    }),
    total,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  });
}

export async function POST(request: NextRequest) {
  const { user, tenant } = await requireDashboardSession();
  try {
    return NextResponse.json(await createSalesDebitNote(tenant.id, user.id, await request.json()));
  } catch (error) {
    if (error instanceof SalesDocumentError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
