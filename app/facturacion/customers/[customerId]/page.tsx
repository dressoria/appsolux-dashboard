import { notFound } from "next/navigation";
import { CustomerTermsEditor } from "@/components/appsolux/customers/customer-terms-editor";
import { CustomerEditor } from "@/components/appsolux/customers/customer-editor";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPrismaClient } from "@/lib/db/prisma";

export default async function CustomerPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const { user, tenant } = await requireDashboardSession();
  const { customerId } = await params;
  const prisma = getPrismaClient();

  const [customer, otherCustomers, distinctValues] = await Promise.all([
    prisma.lightweightCustomer.findFirst({
      where: { id: customerId, tenantId: tenant.id },
    }),
    prisma.lightweightCustomer.findMany({
      where: { tenantId: tenant.id, isActive: true, id: { not: customerId } },
      select: { id: true, name: true, identification: true },
      orderBy: { name: "asc" },
    }),
    prisma.lightweightCustomer
      .findMany({
        where: { tenantId: tenant.id },
        select: { sector: true, groupName: true, zone: true },
      })
      .then((rows) => ({
        sectors: [...new Set(rows.map((r) => r.sector).filter(Boolean))] as string[],
        groups: [...new Set(rows.map((r) => r.groupName).filter(Boolean))] as string[],
        zones: [...new Set(rows.map((r) => r.zone).filter(Boolean))] as string[],
      })),
  ]);

  if (!customer) notFound();

  const serialized = {
    ...customer,
    balance: customer.balance.toString(),
    creditLimit: customer.creditLimit?.toString() ?? null,
    creditTermsDays: customer.creditTermsDays == null ? null : String(customer.creditTermsDays),
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
    taxDataQueriedAt: customer.taxDataQueriedAt?.toISOString() ?? null,
  };

  return (
    <DashboardShell
      contentClassName="mx-auto max-w-6xl"
      mainClassName="px-4 sm:px-6"
    >
      <CustomerEditor
        customer={serialized}
        tenantCustomers={otherCustomers}
        existingSectors={distinctValues.sectors}
        existingGroups={distinctValues.groups}
        existingZones={distinctValues.zones}
      />
      {(user.role === "owner" || user.role === "admin") && <CustomerTermsEditor customerId={customer.id} initial={{ customerType: customer.customerType, dispatchWithoutAdvance: customer.dispatchWithoutAdvance, prepaymentRequired: customer.prepaymentRequired, creditTermsDays: customer.creditTermsDays, creditLimit: customer.creditLimit?.toString() ?? null, commercialBlocked: customer.commercialBlocked }} />}
    </DashboardShell>
  );
}
