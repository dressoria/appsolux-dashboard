import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getPeriods } from "@/lib/core/accounting-periods";
import { getMappings } from "@/lib/core/accounting-parameters";
import { PeriodsClient } from "./periods-client";

const CLOSING_KEYS = [
  "CLOSING_ACCUMULATED_RESULTS",
  "CLOSING_PROFIT_LOSS",
  "CLOSING_CURRENT_RESULT",
] as const;

export default async function PeriodsPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const [periods, allMappings] = await Promise.all([
    getPeriods(tenant.id),
    getMappings(tenant.id),
  ]);

  const closingAccounts = CLOSING_KEYS.map((key) => {
    const mapping = allMappings.find((m) => m.key === key);
    return {
      key,
      label:
        key === "CLOSING_ACCUMULATED_RESULTS"
          ? "Resultados integrales acumulados"
          : key === "CLOSING_PROFIT_LOSS"
            ? "Pérdida o ganancia del ejercicio"
            : "Resultado integral del ejercicio",
      accountCode: mapping?.account?.code ?? null,
      accountName: mapping?.account?.name ?? null,
    };
  });

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Períodos contables</h1>
        </div>
        <PeriodsClient
          canWrite={canWrite}
          initialPeriods={JSON.parse(JSON.stringify(periods))}
          closingAccounts={closingAccounts}
        />
      </div>
    </DashboardShell>
  );
}
