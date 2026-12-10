import { LightweightPaymentMethod } from "@prisma/client";
import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { saleRequestKey } from "@/lib/core/sale-payment-validation";
import { addSalePayment } from "@/lib/core/lightweight-pos";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";

type RouteContext = {
  params: Promise<{
    saleId: string;
  }>;
};

function isPaymentMethod(value: unknown): value is LightweightPaymentMethod {
  return value === "cash" || value === "transfer" || value === "deposit" || value === "card" || value === "debit_card" || value === "credit_card";
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesion requerida." },
        { status: 401 }
      );
    }

    if (!hasPermission(user, "pos:sell")) return NextResponse.json({ ok: false, message: "No tiene permiso para registrar cobros." }, { status: 403 });

    const tenant = await getCurrentTenant(user);
    const { saleId } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const method = body.method;
    const requestKey = saleRequestKey(body.requestKey);
    if (!requestKey) throw new Error("Clave de operación requerida para evitar abonos duplicados.");

    if (!isPaymentMethod(method)) {
      throw new Error("Metodo de abono invalido.");
    }

    const amount =
      typeof body.amount === "number" ? body.amount : Number(body.amount ?? 0);
    const sale = await addSalePayment({
      tenantId: tenant.id,
      createdByUserId: user.id,
      requestKey,
      cashReceived: body.cashReceived === undefined ? undefined : Number(body.cashReceived),
      referenceNumber: typeof body.referenceNumber === "string" ? body.referenceNumber : undefined,
      voucherNumber: typeof body.voucherNumber === "string" ? body.voucherNumber : undefined,
      batchNumber: typeof body.batchNumber === "string" ? body.batchNumber : undefined,
      treasuryAccountId: typeof body.treasuryAccountId === "string" ? body.treasuryAccountId : undefined,
      saleId,
      method,
      amount,
    });

    return NextResponse.json({ ok: true, sale });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "No se pudo registrar abono.",
      },
      { status: 400 }
    );
  }
}
