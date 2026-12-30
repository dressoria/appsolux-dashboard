import Link from "next/link";

import { DashboardShell } from "@/components/appsolux/layout/dashboard-shell";
import { ProformaListClient } from "@/components/appsolux/sales/proforma-list-client";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { listProformasPaginated } from "@/lib/core/lightweight-proformas";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { MultiProformaGlyph, ProformaGlyph } from "@/components/appsolux/sales/proforma-icons";

function integer(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export default async function ProformasPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; from?: string; to?: string; page?: string; perPage?: string }>;
}) {
  const [{ tenant }, params] = await Promise.all([
    requireDashboardSession(),
    searchParams,
  ]);

  const page = integer(params.page, 1);
  const perPageCandidate = integer(params.perPage, 10);
  const perPage = [10, 25, 50, 100].includes(perPageCandidate) ? perPageCandidate : 10;

  const { items: proformas, total } = await listProformasPaginated(
    tenant.id,
    {
      search: params.search,
      from: params.from ? new Date(params.from) : undefined,
      to: params.to ? new Date(`${params.to}T23:59:59.999`) : undefined,
    },
    page,
    perPage,
  );

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  const serialized = proformas.map((item) => {
    const snapshot = item.customerSnapshot as Record<string, string | null>;
    return {
      id: item.id,
      number: item.number,
      customerName: snapshot.name ?? "Consumidor Final",
      customerIdentification: snapshot.identification ?? "9999999999999",
      total: item.total.toString(),
      issueDate: item.issueDate.toISOString(),
      createdAt: item.createdAt.toISOString(),
      status: item.status,
      validUntil: item.validUntil?.toISOString() ?? null,
    };
  });

  return (
    <DashboardShell
      contentClassName="mx-auto max-w-[1600px]"
      mainClassName="px-4 py-5 sm:px-6 sm:py-8"
    >
      <div className="space-y-4">
        {/* ── Toolbar ──────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-10 gap-2 rounded-xl border-slate-200 px-4 text-sm font-semibold"
          >
            <Link href="/facturacion/proformas/batch">
              <MultiProformaGlyph size={18} />
              Proforma múltiple
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="h-10 gap-2 rounded-xl bg-facturom-primary px-4 text-sm font-semibold hover:bg-facturom-primary-soft"
          >
            <Link href={routes.facturacionProformasNew}>
              <ProformaGlyph size={18} className="text-white" />
              + Nueva proforma
            </Link>
          </Button>
        </div>

        <ProformaListClient
          items={serialized}
          page={Math.min(page, totalPages)}
          totalPages={totalPages}
          totalItems={total}
          search={params.search ?? ""}
          from={params.from ?? ""}
          to={params.to ?? ""}
          perPage={perPage}
          basePath={routes.facturacionProformas}
        />
      </div>
    </DashboardShell>
  );
}
