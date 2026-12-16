import { getCurrentUser } from "@/lib/auth/current-user";
import { hasPermission } from "@/lib/auth/permissions";
import type { ReactNode } from "react";

import { ModuleGateLayout } from "@/components/appsolux/billing/module-gate-layout";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

export default async function AccountingLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { tenant } = await requireDashboardSession();
  const user = await getCurrentUser();

  if (!user || user.supportSession || !hasPermission(user, "erp:read")) {
    return (
      <div className="p-6">
        <p>No tienes permiso para acceder a contabilidad.</p>
      </div>
    );
  }

  return (
    <ModuleGateLayout moduleKey="accounting" tenantId={tenant.id}>
      {children}
    </ModuleGateLayout>
  );
}
