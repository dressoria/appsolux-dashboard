import type { ReactNode } from "react";

import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

export default async function TreasuryLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireDashboardSession();

  return <>{children}</>;
}
