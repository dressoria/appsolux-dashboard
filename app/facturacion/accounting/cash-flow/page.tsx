import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { CashFlowClient } from "./cash-flow-client";

export default async function CashFlowPage() {
  await requireDashboardSession();

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad › Reportes contables</p>
          <h1 className="text-3xl font-semibold tracking-tight">Estado de flujos de efectivo</h1>
        </div>
        <CashFlowClient />
      </div>
    </DashboardShell>
  );
}
