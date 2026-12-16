import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getPostableAccounts } from "@/lib/core/accounting-accounts";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getTaxWithholdingMappings } from "@/lib/core/accounting-parameters";
import { TaxCodesClient } from "./tax-codes-client";

export default async function TaxCodesPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const plan = await getActivePlan(tenant.id);
  const accounts = plan ? await getPostableAccounts(tenant.id, plan.id) : [];

  const mappings = await getTaxWithholdingMappings(tenant.id);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Códigos de retención</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Asocia cuentas contables a cada código de retención de IVA y Renta.
          </p>
        </div>
        <TaxCodesClient
          canWrite={canWrite}
          accounts={accounts.filter(a => !a.isGroup).map(a => ({
            id: a.id, code: a.code, name: a.name, rootType: a.rootType,
          }))}
          initialMappings={JSON.parse(JSON.stringify(mappings))} />
      </div>
    </DashboardShell>
  );
}
