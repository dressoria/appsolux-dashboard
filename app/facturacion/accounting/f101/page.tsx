import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { F101Client } from "./f101-client";

export default async function F101Page() {
  const { tenant } = await requireDashboardSession();
  const plan = await getActivePlan(tenant.id);

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">
            Homologación F101 — SRI
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Mapeo de cuentas NIIF a casilleros del formulario 101 del SRI
          </p>
        </div>
        <F101Client hasPlan={!!plan} planName={plan?.name ?? null} />
      </div>
    </DashboardShell>
  );
}
