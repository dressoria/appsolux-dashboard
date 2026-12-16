import { TreasuryPage } from "@/components/appsolux/treasury/treasury-page";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { getTenantCommercialPlan } from "@/lib/core/capabilities";
import { redirect } from "next/navigation";

export default async function Page() {
  const { tenant } = await requireDashboardSession();
  const plan = await getTenantCommercialPlan(tenant.id);

  if (plan === "BASIC") {
    redirect("/facturacion/treasury/cash/accounts");
  }

  if (plan !== "ENTERPRISE") {
    redirect("/facturacion/treasury/portfolio/receivables");
  }

  return <TreasuryPage view="summary" />;
}
