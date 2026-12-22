import { hasPermission } from "@/lib/auth/permissions";
import { requireTenantOperationalAccess, getOperationalAccessErrorResponse } from "@/lib/core/tenant-operational-access";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getJournalEntries, createJournalEntry } from "@/lib/core/accounting-journal";
import { ensurePeriodOpen } from "@/lib/core/accounting-periods";
import type { AccountingJournalEntryStatus, AccountingSourceType } from "@prisma/client";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const sp = req.nextUrl.searchParams;
  const rawPageSize = sp.get("pageSize") ? parseInt(sp.get("pageSize")!, 10) : undefined;
  const pageSize = rawPageSize ? Math.min(Math.max(rawPageSize, 1), 100) : undefined;
  const result = await getJournalEntries(tenant.id, {
    status: (sp.get("status") as AccountingJournalEntryStatus) || undefined,
    sourceType: (sp.get("sourceType") as AccountingSourceType) || undefined,
    dateFrom: sp.get("dateFrom") ? new Date(sp.get("dateFrom")!) : undefined,
    dateTo: sp.get("dateTo") ? new Date(sp.get("dateTo")!) : undefined,
    search: sp.get("search") || undefined,
    page: sp.get("page") ? parseInt(sp.get("page")!, 10) : undefined,
    pageSize,
  });

  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:manage")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  try {
    await requireTenantOperationalAccess(tenant.id);
  } catch (error) {
    const response = getOperationalAccessErrorResponse(error);
    if (response) return NextResponse.json(response.body, { status: response.status });
    throw error;
  }

  const body = await req.json();
  const { date, description, lines } = body;

  if (!date || !description || !Array.isArray(lines)) {
    return NextResponse.json({ error: "Campos obligatorios: date, description, lines." }, { status: 400 });
  }

  if (typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof description !== "string" ||
      !description.trim() || description.length > 500 ||
      lines.length < 2 || lines.length > 100 ||
      !lines.every(line => line &&
        typeof line.accountId === "string" &&
        typeof line.debit === "string" &&
        typeof line.credit === "string" &&
        /^\d{1,10}(\.\d{1,2})?$/.test(line.debit) &&
        /^\d{1,10}(\.\d{1,2})?$/.test(line.credit))) {
    return NextResponse.json({ error: "Datos del asiento inválidos." }, { status: 400 });
  }
  const entryDate = new Date(date);
  if (!Number.isFinite(entryDate.getTime()) ||
      entryDate.toISOString().slice(0, 10) !== date) {
    return NextResponse.json({ error: "Fecha contable inválida." }, { status: 400 });
  }

  try {
    await ensurePeriodOpen(tenant.id, entryDate);
    const entry = await createJournalEntry(
      tenant.id,
      {
        date: entryDate,
        description: description.trim(),
        sourceType: "MANUAL",
        lines: lines.map((line: Record<string, unknown>) => ({
          accountId: line.accountId as string,
          description: typeof line.description === "string" ? line.description.slice(0, 500) : "",
          debit: line.debit as string,
          credit: line.credit as string,
          costCenterId: typeof line.costCenterId === "string" && line.costCenterId ? line.costCenterId : undefined,
          projectId: typeof line.projectId === "string" && line.projectId ? line.projectId : undefined,
        })),
      },
      user.id,
    );
    return NextResponse.json(entry);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al crear asiento";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
