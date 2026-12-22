import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getCostCenters } from "@/lib/core/accounting-cost-centers";
import { CostCentersClient } from "./cost-centers-client";

export default async function CostCentersPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const centers = await getCostCenters(tenant.id);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Centros de costo</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Gestiona centros de costo y proyectos para clasificar movimientos contables.
          </p>
        </div>
        <CostCentersClient
          canWrite={canWrite}
          initialCenters={JSON.parse(JSON.stringify(centers))}
        />
      </div>
    </DashboardShell>
  );
}
