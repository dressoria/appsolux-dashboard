import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getJournalEntries } from "@/lib/core/accounting-journal";
import { JournalClient } from "./journal-client";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getPostableAccounts } from "@/lib/core/accounting-accounts";

export default async function JournalPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso para consultar contabilidad.</p></DashboardShell>;
  }
  const plan = await getActivePlan(tenant.id);
  const accounts = plan ? await getPostableAccounts(tenant.id, plan.id) : [];
  const result = await getJournalEntries(tenant.id, { page: 1, pageSize: 25 });

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Asientos contables</h1>
        </div>
        <JournalClient
          accounts={accounts.filter(a => !a.isGroup).map(a => ({
            id: a.id, code: a.code, name: a.name,
          }))}
          canWrite={hasPermission(user, "erp:manage")}
          initialEntries={JSON.parse(JSON.stringify(result.entries))}
          totalPages={result.totalPages}
          currentPage={result.page}
        />
      </div>
    </DashboardShell>
  );
}
