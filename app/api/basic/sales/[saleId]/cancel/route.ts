import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { cancelSale } from "@/lib/core/lightweight-pos";
import { assertNoBlockingSriDocument, CancellationGuardError } from "@/lib/core/sale-cancellation-guards";
import { TreasuryError } from "@/lib/core/treasury/domain";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";

type RouteContext = {
  params: Promise<{
    saleId: string;
  }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json({ ok: false, message: "Sesión requerida." }, { status: 401 });
    }

    if (!hasPermission(user, "pos:cancel")) {
      return NextResponse.json(
        { ok: false, message: "No tiene permisos para cancelar ventas." },
        { status: 403 },
      );
    }

    const tenant = await getCurrentTenant(user);
    const { saleId } = await context.params;

    await assertNoBlockingSriDocument(tenant.id, saleId);

    let reason: string | undefined;
    try {
      const body = (await request.json()) as { reason?: string };
      if (body.reason && typeof body.reason === "string") reason = body.reason.trim() || undefined;
    } catch {
      // empty body is acceptable
    }

    const sale = await cancelSale(tenant.id, saleId, user.id, reason);

    return NextResponse.json({ ok: true, sale });
  } catch (error) {
    const status = error instanceof CancellationGuardError || error instanceof TreasuryError ? error.status : 400;
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "No se pudo cancelar venta.",
      },
      { status },
    );
  }
}
