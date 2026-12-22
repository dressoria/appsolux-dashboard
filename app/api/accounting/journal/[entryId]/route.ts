import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getJournalEntryById, updateJournalDraft } from "@/lib/core/accounting-journal";
import {
  requireTenantOperationalAccess,
  getOperationalAccessErrorResponse,
} from "@/lib/core/tenant-operational-access";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { entryId } = await params;

  const entry = await getJournalEntryById(tenant.id, entryId);
  if (!entry) return NextResponse.json({ error: "Asiento no encontrado." }, { status: 404 });
  return NextResponse.json(entry);
}


export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sesión requerida." }, { status: 401 },
    );
  }

  if (user.supportSession || !hasPermission(user, "erp:manage")) {
    return NextResponse.json(
      { error: "Permiso contable requerido." }, { status: 403 },
    );
  }

  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");

  if (gate) {
    return NextResponse.json(gate.body, { status: gate.status });
  }

  try {
    await requireTenantOperationalAccess(tenant.id);

    const { entryId } = await params;
    const body = await req.json();

    if (!body || typeof body !== "object" ||
        Array.isArray(body)) {
      throw new Error("Solicitud inválida.");
    }

    const { date, description, expectedUpdatedAt, lines } = body;

    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 500 ||
      typeof expectedUpdatedAt !== "string" ||
      !Array.isArray(lines) ||
      lines.length < 2 ||
      lines.length > 100 ||
      !lines.every(line =>
        line &&
        typeof line.accountId === "string" &&
        (line.id === undefined || typeof line.id === "string") &&
        typeof line.debit === "string" &&
        typeof line.credit === "string" &&
        /^\d{1,10}(\.\d{1,2})?$/.test(line.debit) &&
        /^\d{1,10}(\.\d{1,2})?$/.test(line.credit)
      )
    ) {
      throw new Error("Datos del asiento inválidos.");
    }

    const entryDate = new Date(date);

    if (!Number.isFinite(entryDate.getTime()) ||
        entryDate.toISOString().slice(0, 10) !== date) {
      throw new Error("Fecha contable inválida.");
    }

    const entry = await updateJournalDraft(
      tenant.id,
      entryId,
      {
        date: entryDate,
        description,
        expectedUpdatedAt,
        lines: lines.map((line: Record<string, unknown>) => ({
          id: line.id as string | undefined,
          accountId: line.accountId as string,
          description: typeof line.description === "string"
            ? line.description.slice(0, 500)
            : "",
          debit: line.debit as string,
          credit: line.credit as string,
          costCenterId: typeof line.costCenterId === "string" && line.costCenterId ? line.costCenterId : undefined,
          projectId: typeof line.projectId === "string" && line.projectId ? line.projectId : undefined,
        })),
      },
      user.id,
    );

    return NextResponse.json(entry);
  } catch (error) {
    const operational = getOperationalAccessErrorResponse(error);

    if (operational) {
      return NextResponse.json(
        operational.body, { status: operational.status },
      );
    }

    return NextResponse.json({
      error: error instanceof Error
        ? error.message
        : "No se pudo actualizar el asiento.",
    }, { status: 400 });
  }
}
