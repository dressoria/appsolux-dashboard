import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import { getAccountingSettings } from "@/lib/core/accounting-settings";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import {
  getMappings,
  MAPPING_KEY_TABS,
  MAPPING_KEY_SECTIONS,
  MAPPING_KEY_LABELS,
  getExpectedNature,
  NATURE_LABELS,
} from "@/lib/core/accounting-parameters";
import type { AccountingAccountMappingKey } from "@prisma/client";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getPostableAccounts } from "@/lib/core/accounting-accounts";
import { ParametersClient } from "./parameters-client";

export default async function ParametersPage() {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();
  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return <DashboardShell><p>No tienes permiso contable.</p></DashboardShell>;
  }
  const canWrite = hasPermission(user, "erp:manage");
  const settings = await getAccountingSettings(tenant.id);
  const plan = await getActivePlan(tenant.id);
  const mappings = await getMappings(tenant.id);
  const accounts = plan ? await getPostableAccounts(tenant.id, plan.id) : [];

  const allKeys = Object.values(MAPPING_KEY_TABS).flat();
  const natureMap: Record<string, string | null> = {};
  for (const key of allKeys) {
    natureMap[key] = getExpectedNature(key as AccountingAccountMappingKey);
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <p className="text-sm text-muted-foreground">Contabilidad</p>
          <h1 className="text-3xl font-semibold tracking-tight">Parámetros contables</h1>
        </div>
        <ParametersClient
          canWrite={canWrite}
          tabs={MAPPING_KEY_TABS}
          sections={MAPPING_KEY_SECTIONS}
          labels={MAPPING_KEY_LABELS}
          natureMap={natureMap}
          natureLabels={NATURE_LABELS}
          autoPostingEnabled={settings?.autoPostingEnabled ?? false}
          initialMappings={JSON.parse(JSON.stringify(mappings))}
          accounts={JSON.parse(JSON.stringify(accounts))}
          hasPlan={!!plan}
        />
      </div>
    </DashboardShell>
  );
}
