import { transitionSalesOrder, SalesDocumentError } from "@/lib/core/sales-documents";
import { NextRequest, NextResponse } from "next/server";

import { getPrismaClient } from "@/lib/db/prisma";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

type Context = { params: Promise<{ orderId: string }> };

export async function GET(_: NextRequest, context: Context) {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();
  const { orderId } = await context.params;

  const order = await prisma.salesOrder.findFirst({
    where: { id: orderId, tenantId: tenant.id },
    include: {
      customer: { select: { name: true, identification: true, email: true, phone: true, address: true } },
      items: { include: { product: { select: { name: true, primaryCode: true } } } },
    },
  });

  if (!order) return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });

  return NextResponse.json({ ok: true, order });
}

export async function PATCH(request: NextRequest, context: Context) {
  const { user, tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();
  const { orderId } = await context.params;
  const body = await request.json();

  const order = await prisma.salesOrder.findFirst({
    where: { id: orderId, tenantId: tenant.id },
    include: { items: true },
  });

  if (!order) return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });

  if (body.action === "confirm" || body.action === "cancel") {
    try { return NextResponse.json(await transitionSalesOrder(tenant.id, orderId, body.action)); }
    catch (error) {
      if (error instanceof SalesDocumentError) return NextResponse.json({ error: error.message }, { status: error.status });
      throw error;
    }
  }

  if (body.action === "convert") {
    if (order.status === "CONVERTED") {
      return NextResponse.json({ error: "Orden ya convertida", convertedSaleId: order.convertedSaleId }, { status: 409 });
    }
    if (order.status !== "CONFIRMED") {
      return NextResponse.json({ error: "Confirma la orden antes de convertirla" }, { status: 409 });
    }

    const draftPayload = {
      customerId: order.customerId,
      warehouseId: order.warehouseId,
      observation: order.observation,
      lines: order.items.map((item) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        discountPct: Number(item.quantity) * Number(item.unitPrice) > 0 ? Number(item.discount) / (Number(item.quantity) * Number(item.unitPrice)) * 100 : 0,
        taxRate: Number(item.taxRate),
        description: item.description,
      })),
      sourceOrderId: order.id,
    };

    const draft = await prisma.salesInvoiceDraft.create({
      data: {
        tenantId: tenant.id,
        createdByUserId: user.id,
        payload: draftPayload,
      },
    });

    return NextResponse.json({ ok: true, draftId: draft.id });
  }

  return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
}
