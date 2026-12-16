import { SupportModeBar } from "@/components/appsolux/admin/support-mode-bar";
import type { ReactNode } from "react";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { isClerkAuth } from "@/lib/auth/provider";
import { getTenantModeState } from "@/lib/core/tenant-mode";
import { getTenantPlanState } from "@/lib/core/plans";
import {
  getTenantCommercialPlan,
} from "@/lib/core/capabilities";
import { DashboardFrame } from "./dashboard-frame";
import { buildSidebarNavigation } from "./sidebar";

type DashboardShellProps = {
  children: ReactNode;
  hideTopbar?: boolean;
  mainClassName?: string;
  contentClassName?: string;
};

export async function DashboardShell({
  children,
  hideTopbar = false,
  mainClassName = "px-6 py-8",
  contentClassName = "mx-auto max-w-6xl",
}: DashboardShellProps) {
  const { user, tenant } = await requireDashboardSession();
  const [tenantMode, planState, commercialPlan] = await Promise.all([
    getTenantModeState(tenant),
    getTenantPlanState(tenant.id),
    getTenantCommercialPlan(tenant.id),
  ]);

  const navigationGroups = buildSidebarNavigation(
    tenantMode,
    commercialPlan,
  );
  const userName = user.name?.trim() || "Usuario";
  const tenantName = tenant.name?.trim() || "Tu empresa";

  return (
    <DashboardFrame
      hideTopbar={hideTopbar}
      mainClassName={mainClassName}
      contentClassName={contentClassName}
      userName={userName}
      tenantName={tenantName}
      planName={planState.planName}
      navigationGroups={navigationGroups}
      clerkActive={isClerkAuth()}
    >
      {user.supportSession && <SupportModeBar />}
      {children}
    </DashboardFrame>
  );
}
