import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getPostableAccounts } from "@/lib/core/accounting-accounts";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getCostExpenseConcepts } from "@/lib/core/accounting-concepts";
import { CostsExpensesClient } from "./costs-expenses-client";

export default async function CostsExpensesPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const concepts = await getCostExpenseConcepts(tenant.id);
  const plan = await getActivePlan(tenant.id);
  const accounts = plan ? await getPostableAccounts(tenant.id, plan.id) : [];

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Costos y gastos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gestiona los conceptos de costos y gastos y asocia cuentas contables del plan F101.
          </p>
        </div>
        <CostsExpensesClient
          canWrite={canWrite}
          initialConcepts={JSON.parse(JSON.stringify(concepts))}
          accounts={accounts.filter(a => !a.isGroup && a.rootType === "COST_EXPENSE").map(a => ({
            id: a.id, code: a.code, name: a.name, rootType: a.rootType,
          }))}
        />
      </div>
    </DashboardShell>
  );
}
