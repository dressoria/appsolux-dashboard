import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { EquityChangesClient } from "./equity-changes-client";

export default async function EquityChangesPage() {
  await requireDashboardSession();

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad › Reportes contables</p>
          <h1 className="text-3xl font-semibold tracking-tight">Estado de cambios en el patrimonio</h1>
        </div>
        <EquityChangesClient />
      </div>
    </DashboardShell>
  );
}
