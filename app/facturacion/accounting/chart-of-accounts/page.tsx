import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getAccountTree } from "@/lib/core/accounting-accounts";
import { ChartOfAccountsClient } from "./chart-of-accounts-client";

export default async function ChartOfAccountsPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const plan = await getActivePlan(tenant.id);

  const accounts = plan ? await getAccountTree(tenant.id, plan.id) : [];

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Plan de cuentas</h1>
        </div>
        <ChartOfAccountsClient
          canWrite={canWrite}
          initialAccounts={JSON.parse(JSON.stringify(accounts))}
          hasPlan={!!plan}
          planName={plan?.name ?? null}
        />
      </div>
    </DashboardShell>
  );
}
