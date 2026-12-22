import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getPrismaClient } from "@/lib/db/prisma";

type TraceItem = {
  module: string;
  reference: string;
  origin: string;
  relation: string;
  pdfUrl: string | null;
};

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

  const prisma = getPrismaClient();

  const entry = await prisma.accountingJournalEntry.findFirst({
    where: { id: entryId, tenantId: tenant.id },
    select: {
      id: true, number: true, sourceType: true, sourceId: true,
      status: true, reversalOfId: true,
    },
  });

  if (!entry) return NextResponse.json({ error: "Asiento no encontrado." }, { status: 404 });

  const items: TraceItem[] = [];

  items.push({
    module: "Contabilidad",
    reference: entry.number,
    origin: entry.sourceType,
    relation: "Asiento contable",
    pdfUrl: `/api/accounting/journal/${entry.id}/pdf`,
  });

  if (entry.sourceType === "SALE" && entry.sourceId) {
    const sale = await prisma.lightweightSale.findFirst({
      where: { id: entry.sourceId, tenantId: tenant.id },
      select: { id: true, total: true, originalIssuedAt: true, createdAt: true },
    });
    if (sale) {
      const sriDoc = await prisma.sriDocument.findFirst({
        where: { tenantId: tenant.id, sourceType: "BASIC_SALE", sourceId: sale.id, status: "AUTHORIZED" },
        select: { id: true, ridePdfStorageKey: true, sequentialNumber: true },
      });
      items.push({
        module: "Ventas",
        reference: sriDoc?.sequentialNumber ? String(sriDoc.sequentialNumber) : sale.id,
        origin: "Factura de venta",
        relation: "Documento de venta",
        pdfUrl: sriDoc ? `/api/sri/documents/${sriDoc.id}/download-ride` : null,
      });
    }
  }

  if (entry.sourceType === "PURCHASE" && entry.sourceId) {
    const purchase = await prisma.purchaseDocument.findFirst({
      where: { id: entry.sourceId, tenantId: tenant.id },
      select: { id: true, supplierDocumentNumber: true, xmlPath: true, ridePath: true, total: true },
    });
    if (purchase) {
      items.push({
        module: "Compras",
        reference: purchase.supplierDocumentNumber ?? purchase.id,
        origin: "Factura de compra",
        relation: "Documento de compra",
        pdfUrl: purchase.xmlPath ? `/api/purchases/documents/${purchase.id}/xml` : null,
      });
    }
  }

  if (entry.sourceType === "TREASURY" && entry.sourceId) {
    const movement = await prisma.treasuryMovement.findFirst({
      where: { id: entry.sourceId, tenantId: tenant.id },
      select: {
        id: true, description: true, movementType: true, direction: true,
        amount: true, reference: true,
        account: { select: { name: true } },
      },
    });
    if (movement) {
      items.push({
        module: "Tesorería",
        reference: movement.reference ?? movement.id,
        origin: `${movement.direction === "IN" ? "Ingreso" : "Egreso"} — ${movement.account.name}`,
        relation: "Movimiento de tesorería",
        pdfUrl: null,
      });
    }
  }

  if (entry.sourceType === "REVERSAL" && entry.sourceId) {
    const original = await prisma.accountingJournalEntry.findFirst({
      where: { id: entry.sourceId, tenantId: tenant.id },
      select: { id: true, number: true, sourceType: true, description: true },
    });
    if (original) {
      items.push({
        module: "Contabilidad",
        reference: original.number,
        origin: original.sourceType,
        relation: "Asiento original (reversado)",
        pdfUrl: `/api/accounting/journal/${original.id}/pdf`,
      });
    }
  }

  if (entry.sourceType === "CLOSING" && entry.sourceId) {
    items.push({
      module: "Cierre contable",
      reference: entry.sourceId,
      origin: "Cierre del ejercicio",
      relation: "Proceso de cierre",
      pdfUrl: null,
    });
  }

  if (entry.reversalOfId) {
    const reversed = await prisma.accountingJournalEntry.findFirst({
      where: { id: entry.reversalOfId, tenantId: tenant.id },
      select: { id: true, number: true },
    });
    if (reversed) {
      items.push({
        module: "Contabilidad",
        reference: reversed.number,
        origin: "Reversión",
        relation: "Asiento revertido por este",
        pdfUrl: `/api/accounting/journal/${reversed.id}/pdf`,
      });
    }
  }

  return NextResponse.json(items);
}
