import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getCostCenters } from "@/lib/core/accounting-cost-centers";
import { LedgerClient } from "./ledger-client";

export default async function LedgerPage() {
  const { tenant } = await requireDashboardSession();
  const costCenters = await getCostCenters(tenant.id);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad › Reportes contables</p>
          <h1 className="text-3xl font-semibold tracking-tight">Libro mayor</h1>
        </div>
        <LedgerClient costCenters={costCenters.filter(c => c.active).map(c => ({ id: c.id, code: c.code, name: c.name, type: c.type }))} />
      </div>
    </DashboardShell>
  );
}
