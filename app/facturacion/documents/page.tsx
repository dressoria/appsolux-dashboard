import { BillingDocumentsClient } from "@/components/appsolux/billing/billing-documents-client";
import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { routes } from "@/config/routes";
import { queryDocumentsPage } from "@/lib/core/billing/billing-documents-query";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";

type FilterKey = "all" | "receipt" | "sri" | "credit_note" | "debit_note" | "authorized" | "pending" | "rejected" | "canceled";
type Props = { searchParams: Promise<{
  q?: string; type?: string; page?: string; perPage?: string;
  from?: string; to?: string; sort?: string;
  establishment?: string; issuePoint?: string; paymentMethod?: string;
}> };
const FILTERS = new Set<FilterKey>(["all", "receipt", "sri", "credit_note", "debit_note", "authorized", "pending", "rejected", "canceled"]);
function integer(value: string | undefined, fallback: number) { const parsed = Number.parseInt(value ?? "", 10); return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback; }
function dateValue(value: string | undefined, end = false) { if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined; const date = new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}-05:00`); return Number.isNaN(date.getTime()) ? undefined : date; }

export default async function FacturacionDocumentsPage({ searchParams }: Props) {
  const { tenant } = await requireDashboardSession();
  const params = await searchParams;
  const page = integer(params.page, 1);
  const perPageCandidate = integer(params.perPage, 10);
  const perPage = [10, 25, 50, 100].includes(perPageCandidate) ? perPageCandidate : 10;
  const type = FILTERS.has(params.type as FilterKey) ? (params.type as FilterKey) : "all";
  const sort = params.sort === "total" ? ("total" as const) : ("date" as const);

  const result = await queryDocumentsPage(tenant.id, {
    type,
    search: params.q,
    from: dateValue(params.from),
    to: dateValue(params.to, true),
    sort,
    establishmentId: params.establishment || undefined,
    issuePointId: params.issuePoint || undefined,
    paymentMethod: params.paymentMethod || undefined,
  }, page, perPage);

  const totalPages = Math.max(1, Math.ceil(result.total / perPage));

  return (
    <DashboardShell mainClassName="px-4 py-6 sm:px-6 sm:py-8" contentClassName="mx-auto max-w-7xl">
      <BillingDocumentsClient
        items={result.items}
        page={Math.min(page, totalPages)}
        totalPages={totalPages}
        totalItems={result.total}
        currentFilter={type}
        search={params.q ?? ""}
        from={params.from ?? ""}
        to={params.to ?? ""}
        perPage={perPage}
        sort={sort}
        basePath={routes.facturacionDocuments}
        posPath={routes.facturacionPos}
        establishment={params.establishment ?? ""}
        issuePoint={params.issuePoint ?? ""}
        paymentMethod={params.paymentMethod ?? ""}
      />
    </DashboardShell>
  );
}
