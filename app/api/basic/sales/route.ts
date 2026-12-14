import { LightweightPaymentMethod } from "@prisma/client";
import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { saleRequestKey } from "@/lib/core/sale-payment-validation";
import { startSriFlowFromBasicSale, validateSriPrerequisites } from "@/lib/core/basic-sales-sri";
import { createSale, listSales } from "@/lib/core/lightweight-pos";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";

const VALID_PAYMENT_METHODS = new Set([
  "cash", "check", "deposit", "transfer",
  "debit_card", "credit_card", "card", "credit",
]);

function isPaymentMethod(value: unknown): value is LightweightPaymentMethod {
  return typeof value === "string" && VALID_PAYMENT_METHODS.has(value);
}

function readItems(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    const row = item as Record<string, unknown>;
    return {
      productId: typeof row.productId === "string" ? row.productId : "",
      quantity:
        typeof row.quantity === "number"
          ? row.quantity
          : Number(row.quantity ?? 0),
      discountAmount:
        typeof row.discountAmount === "number"
          ? row.discountAmount
          : Number(row.discountAmount ?? 0),
      unitPrice:
        typeof row.unitPrice === "number"
          ? row.unitPrice
          : row.unitPrice === undefined
            ? undefined
            : Number(row.unitPrice),
      description:
        typeof row.description === "string" ? row.description : undefined,
    };
  });
}

function isOutputMode(
  value: unknown,
): value is "internal_receipt" | "sri_invoice" {
  return value === "internal_receipt" || value === "sri_invoice";
}

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, message: "Sesion requerida." },
      { status: 401 },
    );
  }

  const tenant = await getCurrentTenant(user);
  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status");
  const sales = await listSales(tenant.id, {
    status:
      status === "paid" || status === "pending" || status === "canceled"
        ? status
        : "all",
  });

  return NextResponse.json({ ok: true, sales });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesion requerida." },
        { status: 401 },
      );
    }

    if (!hasPermission(user, "pos:sell")) return NextResponse.json({ ok: false, message: "No tiene permiso para registrar ventas." }, { status: 403 });

    const tenant = await getCurrentTenant(user);
    const body = (await request.json()) as Record<string, unknown>;
    const method = body.paymentMethod;
    const requestKey = saleRequestKey(body.requestKey);
    if (!requestKey) throw new Error("Clave de operación requerida para evitar ventas duplicadas.");

    if (!isPaymentMethod(method)) {
      throw new Error("Metodo de pago invalido.");
    }

    const outputMode = isOutputMode(body.outputMode)
      ? body.outputMode
      : "internal_receipt";

    const payments = Array.isArray(body.payments)
      ? (body.payments as Array<Record<string, unknown>>).map((p) => {
          if (!p || !isPaymentMethod(p.method)) throw new Error("Método de pago combinado inválido.");
          return ({
          method: p.method,
          amount: typeof p.amount === "number" ? p.amount : Number(p.amount ?? 0),
          treasuryAccountId: typeof p.treasuryAccountId === "string" ? p.treasuryAccountId : undefined,
          referenceNumber: typeof p.referenceNumber === "string" ? p.referenceNumber : undefined,
          batchNumber: typeof p.batchNumber === "string" ? p.batchNumber : undefined,
          voucherNumber: typeof p.voucherNumber === "string" ? p.voucherNumber : undefined,
          dueDate: typeof p.dueDate === "string" ? p.dueDate : undefined,
        }); })
      : undefined;

    if (outputMode === "sri_invoice") {
      const sriCheck = await validateSriPrerequisites({
        tenantId: tenant.id,
        customerId:
          typeof body.customerId === "string" && body.customerId
            ? body.customerId
            : undefined,
        establishmentId:
          typeof body.establishmentId === "string"
            ? body.establishmentId
            : undefined,
        issuePointId:
          typeof body.issuePointId === "string"
            ? body.issuePointId
            : undefined,
      });
      if (!sriCheck.ok) {
        return NextResponse.json(
          { ok: false, message: sriCheck.error },
          { status: 422 },
        );
      }
    }

    const sale = await createSale({
      tenantId: tenant.id,
      createdByUserId: user.id,
      requestKey,
      cashReceived: body.cashReceived === undefined ? undefined : Number(body.cashReceived),
      referenceNumber: typeof body.referenceNumber === "string" ? body.referenceNumber : undefined,
      voucherNumber: typeof body.voucherNumber === "string" ? body.voucherNumber : undefined,
      batchNumber: typeof body.batchNumber === "string" ? body.batchNumber : undefined,
      treasuryAccountId: typeof body.treasuryAccountId === "string" ? body.treasuryAccountId : undefined,
      customerId:
        typeof body.customerId === "string" && body.customerId
          ? body.customerId
          : undefined,
      sourceOrderId: typeof body.sourceOrderId === "string" ? body.sourceOrderId : undefined,
      warehouseId: typeof body.warehouseId === "string" ? body.warehouseId : undefined,
      invoiceKind: body.invoiceKind === "EXPORT" || body.invoiceKind === "REIMBURSEMENT" ? body.invoiceKind : undefined,
      dueDate: typeof body.dueDate === "string" ? body.dueDate : undefined,
      shipmentGuideId: typeof body.shipmentGuideId === "string" ? body.shipmentGuideId : undefined,
      exportData: body.exportData && typeof body.exportData === "object" ? body.exportData as Record<string, unknown> : undefined,
      reimbursementData: body.reimbursementData && typeof body.reimbursementData === "object" ? body.reimbursementData as Record<string, unknown> : undefined,
      establishmentId: typeof body.establishmentId === "string" ? body.establishmentId : undefined,
      issuePointId: typeof body.issuePointId === "string" ? body.issuePointId : undefined,
      paymentMethod: method,
      paidAmount:
        typeof body.paidAmount === "number"
          ? body.paidAmount
          : body.paidAmount === undefined ? undefined : Number(body.paidAmount),
      sriPaymentCode:
        typeof body.sriPaymentCode === "string"
          ? body.sriPaymentCode
          : undefined,
      notes: typeof body.notes === "string" ? body.notes : undefined,
      payments,
      items: readItems(body.items),
    });

    let output: Record<string, unknown> = {
      mode: outputMode,
      status: "completed",
      saleId: sale.id,
    };

    if (outputMode === "sri_invoice") {
      try {
        const sri = await startSriFlowFromBasicSale({
          tenantId: tenant.id,
          saleId: sale.id,
          requestedByUserId: user.id,
          establishmentId:
            typeof body.establishmentId === "string"
              ? body.establishmentId
              : undefined,
          issuePointId:
            typeof body.issuePointId === "string"
              ? body.issuePointId
              : undefined,
        });

        output = {
          ...output,
          status: "completed",
          sri,
        };
      } catch (sriError) {
        output = {
          ...output,
          status: "partial",
          errorMessage:
            sriError instanceof Error
              ? sriError.message
              : "La venta se creo, pero no se pudo iniciar la factura SRI.",
        };
      }
    }

    return NextResponse.json({ ok: true, sale, output });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "No se pudo crear venta.",
      },
      { status: 400 },
    );
  }
}
