import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";

import { getPrismaClient } from "@/lib/db/prisma";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

type Context = { params: Promise<{ noteId: string }> };

export async function GET(_: NextRequest, context: Context) {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();
  const { noteId } = await context.params;

  const note = await prisma.salesCreditNote.findFirst({
    where: { id: noteId, tenantId: tenant.id },
    include: {
      items: true,
      sourceSriDocument: {
        select: {
          id: true,
          customerName: true,
          customerIdentification: true,
          issuedAt: true,
          grandTotal: true,
          sequentialNumber: true,
          establishment: { select: { code: true } },
          issuePoint: { select: { code: true } },
        },
      },
    },
  });

  if (!note) return NextResponse.json({ error: "Nota de crédito no encontrada" }, { status: 404 });

  return NextResponse.json({ ok: true, note });
}

export async function PATCH(request: NextRequest, context: Context) {
  const { user, tenant } = await requireDashboardSession();
  if (!hasPermission(user, "pos:cancel")) return NextResponse.json({ error: "No tiene permiso para cancelar notas de crédito." }, { status: 403 });
  const prisma = getPrismaClient();
  const { noteId } = await context.params;
  const body = await request.json();
  if (body.action !== "cancel") return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  const result = await prisma.salesCreditNote.updateMany({
    where: { id: noteId, tenantId: tenant.id, status: { in: ["DRAFT", "REJECTED"] } },
    data: { status: "CANCELLED" },
  });
  if (!result.count) {
    const note = await prisma.salesCreditNote.findFirst({ where: { id: noteId, tenantId: tenant.id }, select: { id: true } });
    return NextResponse.json({ error: note ? "Solo se pueden cancelar notas de crédito en borrador o rechazadas." : "Nota de crédito no encontrada" }, { status: note ? 409 : 404 });
  }
  return NextResponse.json({ ok: true, status: "CANCELLED" });
}
