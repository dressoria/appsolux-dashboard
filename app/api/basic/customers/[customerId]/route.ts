import { withSupportAudit } from "@/lib/core/support-route-audit";
import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { updateCustomer } from "@/lib/core/lightweight-pos";
import { isCustomerInternalCodeConflict } from "@/lib/core/customer-internal-code";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { getPrismaClient } from "@/lib/db/prisma";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import {
  validateTenantMembership,
  validateRelatedCustomer,
} from "@/lib/core/people-validation";

type RouteContext = {
  params: Promise<{
    customerId: string;
  }>;
};

function getString(body: Record<string, unknown>, key: string) {
  const value = body[key];
  return typeof value === "string" ? value.trim() : undefined;
}

function getEmails(body: Record<string, unknown>) {
  return Array.isArray(body.emails)
    ? body.emails.filter((value): value is string => typeof value === "string")
    : undefined;
}

function getStrings(body: Record<string, unknown>, key: string) {
  return Array.isArray(body[key])
    ? body[key].filter((value): value is string => typeof value === "string")
    : undefined;
}

async function PATCHHandler(request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, message: "Sesion requerida." },
        { status: 401 },
      );
    }

    const tenant = await getCurrentTenant(user);
    await requireTenantOperationalAccess(tenant.id);
    const { customerId } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const assignedSellerId = getString(body, "assignedSellerId");
    if (assignedSellerId) {
      await validateTenantMembership(tenant.id, assignedSellerId, "vendedor");
    }

    const relatedCustomerId = getString(body, "relatedCustomerId");
    if (relatedCustomerId) {
      await validateRelatedCustomer(tenant.id, relatedCustomerId, customerId);
    }

    const invoiceThirdPartyCustomerId = getString(
      body,
      "invoiceThirdPartyCustomerId",
    );
    if (invoiceThirdPartyCustomerId) {
      await validateRelatedCustomer(
        tenant.id,
        invoiceThirdPartyCustomerId,
        customerId,
      );
    }

    const emails = getEmails(body);
    const identificationType = getString(body, "identificationType");
    const customer = await updateCustomer({
      tenantId: tenant.id,
      customerId,
      name: getString(body, "name"),
      tradeName: getString(body, "tradeName"),
      internalCode: getString(body, "internalCode"),
      phone: getString(body, "phone"),
      phoneNumbers: getStrings(body, "phoneNumbers"),
      email: emails?.[0] ?? getString(body, "email"),
      additionalEmails: emails?.slice(1),
      address: getString(body, "address"),
      country: getString(body, "country"),
      province: getString(body, "province"),
      city: getString(body, "city"),
      parish: getString(body, "parish"),
      sector: getString(body, "sector"),
      zone: getString(body, "zone"),
      customerType: getString(body, "customerType"),
      customerOrigin: getString(body, "customerOrigin"),
      groupName: getString(body, "groupName"),
      assignedSellerId,
      isRelated:
        typeof body.isRelated === "boolean" ? body.isRelated : undefined,
      isForeign:
        typeof body.isForeign === "boolean" ? body.isForeign : undefined,
      invoiceThirdParty:
        typeof body.invoiceThirdParty === "boolean"
          ? body.invoiceThirdParty
          : undefined,
      identificationType:
        identificationType === "" ? null : (identificationType as never),
      identification: getString(body, "identification"),
      taxpayerStatus: getString(body, "taxpayerStatus"),
      taxpayerLegalName: getString(body, "taxpayerLegalName"),
      taxpayerTradeName: getString(body, "taxpayerTradeName"),
      taxpayerType: getString(body, "taxpayerType"),
      economicActivity: getString(body, "economicActivity"),
      taxDataSource: getString(body, "taxDataSource"),
      taxDataQueriedAt: getString(body, "taxDataQueriedAt")
        ? new Date(getString(body, "taxDataQueriedAt")!)
        : undefined,
      notes: getString(body, "notes"),
      isActive: typeof body.isActive === "boolean" ? body.isActive : undefined,
      gender: getString(body, "gender"),
      relatedCustomerId,
      invoiceThirdPartyCustomerId,
    });

    return NextResponse.json({ ok: true, customer });
  } catch (error) {
    if (isCustomerInternalCodeConflict(error)) {
      return NextResponse.json({ ok: false, message: "Ya existe un cliente con este código interno en tu empresa." }, { status: 409 });
    }
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "No se pudo actualizar.",
      },
      { status: 400 },
    );
  }
}

async function DELETEHandler(_request: Request, context: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user)
      return NextResponse.json(
        { ok: false, message: "Sesion requerida." },
        { status: 401 },
      );
    const tenant = await getCurrentTenant(user);
    await requireTenantOperationalAccess(tenant.id);
    const { customerId } = await context.params;
    const prisma = getPrismaClient();
    const customer = await prisma.lightweightCustomer.findFirst({
      where: { id: customerId, tenantId: tenant.id },
      select: { id: true, _count: { select: { sales: true } } },
    });
    if (!customer)
      return NextResponse.json(
        { ok: false, message: "Cliente no encontrado." },
        { status: 404 },
      );
    if (customer._count.sales > 0) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Este cliente tiene ventas. Desactivalo para conservar el historial.",
        },
        { status: 400 },
      );
    }
    await prisma.lightweightCustomer.delete({ where: { id: customer.id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "No se pudo eliminar.",
      },
      { status: 400 },
    );
  }
}

export const PATCH = withSupportAudit(PATCHHandler);
export const DELETE = withSupportAudit(DELETEHandler);
