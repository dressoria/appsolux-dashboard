import { withSupportAudit } from "@/lib/core/support-route-audit";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  updateSupplier,
  deactivateSupplier,
  type SupplierInput,
} from "@/lib/core/lightweight-suppliers";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import {
  validateTenantMembership,
  validateRelatedSupplier,
} from "@/lib/core/people-validation";

type Context = { params: Promise<{ supplierId: string }> };

async function PATCHHandler(request: Request, context: Context) {
  try {
    const user = await getCurrentUser();
    if (!user)
      return NextResponse.json(
        { message: "Sesión requerida." },
        { status: 401 },
      );
    const tenant = await getCurrentTenant(user);
    const gate = await gateModuleApiAccess(tenant.id, "suppliers");
    if (gate) return NextResponse.json(gate.body, { status: gate.status });
    const { supplierId } = await context.params;
    const body = (await request.json()) as Omit<
      SupplierInput,
      "tenantId" | "supplierId"
    >;

    if (body.assignedBuyerId) {
      await validateTenantMembership(
        tenant.id,
        body.assignedBuyerId,
        "comprador",
      );
    }

    if (body.relatedSupplierId) {
      await validateRelatedSupplier(
        tenant.id,
        body.relatedSupplierId,
        supplierId,
      );
    }

    return NextResponse.json({
      supplier: await updateSupplier({
        ...body,
        tenantId: tenant.id,
        supplierId,
      }),
    });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el proveedor.",
      },
      { status: 400 },
    );
  }
}

async function DELETEHandler(_request: Request, context: Context) {
  try {
    const user = await getCurrentUser();
    if (!user)
      return NextResponse.json(
        { message: "Sesión requerida." },
        { status: 401 },
      );
    const tenant = await getCurrentTenant(user);
    const gate = await gateModuleApiAccess(tenant.id, "suppliers");
    if (gate) return NextResponse.json(gate.body, { status: gate.status });
    const { supplierId } = await context.params;
    const result = await deactivateSupplier(tenant.id, supplierId);
    return NextResponse.json({ supplier: result });
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "No se pudo desactivar el proveedor.",
      },
      { status: 400 },
    );
  }
}

export const PATCH = withSupportAudit(PATCHHandler);
export const DELETE = withSupportAudit(DELETEHandler);
