import { NextRequest, NextResponse } from "next/server";

import {
  queryDocumentsSummary,
  queryDocumentsCount,
  queryEstablishmentsAndIssuePoints,
  type DocumentQueryFilters,
} from "@/lib/core/billing/billing-documents-query";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

function dateValue(value: string | null, end = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}-05:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function buildFilters(url: URL): DocumentQueryFilters {
  return {
    type: url.searchParams.get("type") ?? undefined,
    search: url.searchParams.get("q") ?? undefined,
    from: dateValue(url.searchParams.get("from")) ?? undefined,
    to: dateValue(url.searchParams.get("to"), true) ?? undefined,
    sriStatus: url.searchParams.get("sriStatus") ?? undefined,
    paymentStatus: url.searchParams.get("paymentStatus") ?? undefined,
    paymentMethod: url.searchParams.get("paymentMethod") ?? undefined,
    establishmentId: url.searchParams.get("establishmentId") ?? undefined,
    issuePointId: url.searchParams.get("issuePointId") ?? undefined,
    sort: (url.searchParams.get("sort") as "date" | "total") ?? "date",
  };
}

export async function GET(request: NextRequest) {
  const { tenant } = await requireDashboardSession();
  const url = request.nextUrl;
  const filters = buildFilters(url);

  const mode = url.searchParams.get("mode") ?? "summary";

  if (mode === "count") {
    const count = await queryDocumentsCount(tenant.id, filters);
    return NextResponse.json({ count });
  }

  if (mode === "filters") {
    const data = await queryEstablishmentsAndIssuePoints(tenant.id);
    return NextResponse.json(data);
  }

  const summary = await queryDocumentsSummary(tenant.id, filters);
  return NextResponse.json(summary);
}
