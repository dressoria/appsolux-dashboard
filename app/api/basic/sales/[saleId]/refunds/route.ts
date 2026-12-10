import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { getSaleRefunds, recordSaleRefund } from "@/lib/core/treasury/sale-refunds";
import { TreasuryError } from "@/lib/core/treasury/domain";

type Context = { params: Promise<{ saleId: string }> };
async function handle(request: Request, context: Context) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ ok: false, message: "Sesión requerida." }, { status: 401 });
    if (!hasPermission(user, "pos:cancel")) return NextResponse.json({ ok: false, message: "No tiene permisos para registrar devoluciones." }, { status: 403 });
    const tenant = await getCurrentTenant(user), { saleId } = await context.params;
    const actor = { tenantId: tenant.id, userId: user.id };
    if (request.method === "GET") return NextResponse.json({ ok: true, obligation: await getSaleRefunds(actor, saleId) }, { headers: { "Cache-Control": "private, no-store" } });
    const input: unknown = await request.json();
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new TreasuryError("Datos de devolución inválidos.");
    return NextResponse.json({ ok: true, refund: await recordSaleRefund(actor, saleId, input as Record<string, unknown>) });
  } catch (error) {
    const duplicate = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
    return NextResponse.json({ ok: false, message: duplicate ? "La devolución o referencia ya está registrada." : error instanceof Error ? error.message : "No se pudo registrar la devolución." }, { status: duplicate ? 409 : error instanceof TreasuryError ? error.status : 400 });
  }
}
export { handle as GET, handle as POST };
