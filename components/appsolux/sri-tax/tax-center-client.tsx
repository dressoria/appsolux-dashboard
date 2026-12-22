"use client";

import { useState } from "react";
import Link from "next/link";
import { BlobButton } from "@/components/ui/blob-button";
import type { buildSriTaxSummary } from "@/lib/core/sri-tax/sri-tax-summary";
import type { getReceivedSyncState } from "@/lib/core/sri-tax/received-documents";
import type { TaxIssue } from "@/lib/core/sri-tax/types";
import { ReceivedDocumentsClient } from "./received-documents-client";
import { AtsReportClient } from "./ats-report-client";
import { AtsTalonClient } from "./ats-talon-client";
import { Iva104Client } from "./iva-104-client";
import { ObligationsOverview } from "./obligations-overview";
import {
  currency,
  fieldClass,
  IssuesTable,
  LoadingError,
  Metric,
  Notice,
  useTaxResource,
} from "./tax-ui";

export type TaxView =
  "summary" | "received" | "ats" | "ats-summary" | "iva-104" | "validations";
export type PeriodSelection = {
  year: number;
  month: number;
  frequency: "MONTHLY" | "SEMIANNUAL";
};
export const periodQuery = (period: PeriodSelection) =>
  new URLSearchParams({
    year: String(period.year),
    month: String(period.month),
    frequency: period.frequency,
  }).toString();

export type DocTypeFilter = "ALL" | "ELECTRONIC" | "PHYSICAL";

export function TaxCenterClient({
  view,
  initialYear,
  initialMonth,
}: {
  view: TaxView;
  initialYear: number;
  initialMonth: number;
}) {
  const [selection, setSelection] = useState<PeriodSelection>({
    year: initialYear,
    month: initialMonth,
    frequency: "MONTHLY",
  });
  const [period, setPeriod] = useState(selection);
  const [revision, setRevision] = useState(0);
  const [docFilter, setDocFilter] = useState<DocTypeFilter>("ALL");
  if (view === "received") return <ReceivedDocumentsClient />;
  const isAts = view === "ats" || view === "ats-summary";
  return (
    <div className="space-y-6">
      <form
        className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4 sm:p-5"
        onSubmit={(event) => {
          event.preventDefault();
          setPeriod({ ...selection });
          setRevision((value) => value + 1);
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          Presentación
          <select
            aria-label="Frecuencia de consulta"
            className={fieldClass}
            value={selection.frequency}
            onChange={(e) => {
              const frequency = e.target.value as PeriodSelection["frequency"];
              setSelection((s) => ({
                ...s,
                frequency,
                month:
                  frequency === "SEMIANNUAL"
                    ? s.month <= 6
                      ? 6
                      : 12
                    : s.month,
              }));
            }}
          >
            <option value="MONTHLY">Mensual</option>
            <option value="SEMIANNUAL">Semestral</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {selection.frequency === "MONTHLY" ? "Mes" : "Semestre"}
          <select
            aria-label={selection.frequency === "MONTHLY" ? "Mes" : "Semestre"}
            className={fieldClass}
            value={selection.month}
            onChange={(e) =>
              setSelection((s) => ({ ...s, month: Number(e.target.value) }))
            }
          >
            {selection.frequency === "MONTHLY" ? (
              [
                "Enero",
                "Febrero",
                "Marzo",
                "Abril",
                "Mayo",
                "Junio",
                "Julio",
                "Agosto",
                "Septiembre",
                "Octubre",
                "Noviembre",
                "Diciembre",
              ].map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))
            ) : (
              <>
                <option value={6}>Primer semestre</option>
                <option value={12}>Segundo semestre</option>
              </>
            )}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">
          Año
          <input
            className={`${fieldClass} w-28`}
            type="number"
            min={2000}
            max={initialYear}
            required
            value={selection.year}
            onChange={(e) =>
              setSelection((s) => ({ ...s, year: Number(e.target.value) }))
            }
          />
        </label>
        {isAts && (
          <label className="grid gap-1 text-sm font-medium">
            Tipo de documento
            <select
              aria-label="Tipo de documento"
              className={fieldClass}
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value as DocTypeFilter)}
            >
              <option value="ALL">Todos</option>
              <option value="ELECTRONIC">Electrónicos</option>
              <option value="PHYSICAL">Físicos</option>
            </select>
          </label>
        )}
        <BlobButton type="submit">
          {view === "ats-summary" ? "Procesar" : "Consultar período"}
        </BlobButton>
      </form>
      {view === "summary" && <SummaryClient query={`${periodQuery(period)}&revision=${revision}`} />}
      {view === "ats-summary" && (
        <AtsTalonClient
          key={periodQuery(period)}
          query={periodQuery(period)}
          revision={revision}
          docFilter={docFilter}
        />
      )}
      {view === "ats" && (
        <AtsReportClient
          key={periodQuery(period)}
          query={periodQuery(period)}
          summary={false}
          revision={revision}
          docFilter={docFilter}
        />
      )}
      {view === "iva-104" && (
        <Iva104Client key={periodQuery(period)} period={period} />
      )}
      {view === "validations" && (
        <ValidationsClient query={`${periodQuery(period)}&revision=${revision}`} />
      )}
    </div>
  );
}

function SummaryClient({ query }: { query: string }) {
  const { data, loading, error, loadedAt } = useTaxResource<
    ReturnType<typeof buildSriTaxSummary> & {
      sync: Awaited<ReturnType<typeof getReceivedSyncState>>;
    }
  >(`/api/sri-tax/summary?${query}`);
  return (
    <div className="space-y-5">
      <LoadingError loading={loading} error={error} />
      {data && (
        <>
          <ObligationsOverview company={data.company} period={data.period.label} loadedAt={loadedAt} />
          <h2 className="pt-2 text-lg font-semibold">Actividad registrada en Facturom</h2>
          <p className="text-sm text-slate-600">Información secundaria del período. Los valores registrados no equivalen a valores declarados ante el SRI.</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric
              label="Ventas netas registradas"
              value={currency(data.sales.base)}
            />
            <Metric
              label="IVA generado registrado"
              value={currency(data.sales.iva)}
            />
            <Metric
              label="Compras netas registradas"
              value={currency(data.purchases.base)}
            />
            <Metric
              label="IVA compras / crédito potencial"
              value={currency(data.purchases.iva)}
            />
            <Metric
              label="Retenciones emitidas"
              value={currency(data.issuedWithholdings)}
            />
            <Metric
              label="Retenciones recibidas"
              value={currency(data.receivedWithholdings)}
            />
            <Metric
              label="Comprobantes con problemas"
              value={String(data.problems)}
            />
          </div>
          <Notice>{data.coverage}</Notice>
          <section className="space-y-3 rounded-xl border p-4">
            <h2 className="font-semibold">Estado del período</h2>
            <p className="text-sm">ATS: {data.atsStatus}</p>
            <p className="text-sm">Formulario IVA: {data.ivaStatus}</p>
            <p className="text-sm">
              Comprobantes recibidos: {data.received.registered} registrados ·{" "}
              {data.received.pending} pendientes
            </p>
          </section>
          <section className="space-y-2 rounded-xl border p-4">
            <h2 className="font-semibold">
              Comprobantes recibidos · automatización
            </h2>
            <p className="text-sm">
              Estado:{" "}
              {data.sync.available
                ? data.sync.syncStatus === "ACTIVE"
                  ? "Activo"
                  : data.sync.syncStatus === "ERROR"
                    ? "Error"
                    : "Pendiente"
                : "Pendiente de instalación"}
            </p>
            <p className="text-sm">
              Última sincronización:{" "}
              {data.sync.lastSyncAt
                ? new Date(data.sync.lastSyncAt).toLocaleString("es-EC", {
                    timeZone: "America/Guayaquil",
                  })
                : "No disponible"}
            </p>
            <Link
              className="text-sm text-blue-600"
              href="/facturacion/sri/received"
            >
              Ver comprobantes
            </Link>
          </section>
        </>
      )}
    </div>
  );
}

function ValidationsClient({ query }: { query: string }) {
  const [severity, setSeverity] = useState("");
  const [type, setType] = useState("");
  const { data, loading, error } = useTaxResource<{ issues: TaxIssue[] }>(
    `/api/sri-tax/validations?${query}&severity=${severity}&type=${type}`,
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">
          Severidad
          <select
            className={fieldClass}
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
          >
            <option value="">Todas</option>
            <option value="ERROR">Errores</option>
            <option value="WARNING">Advertencias</option>
            <option value="INFO">Información</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Tipo
          <select
            className={fieldClass}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="SALE">Ventas / emitidos</option>
            <option value="PURCHASE">Compras</option>
            <option value="RECEIVED">Recibidos</option>
            <option value="PERIOD">Período</option>
            <option value="ATS">ATS</option>
          </select>
        </label>
      </div>
      <LoadingError loading={loading} error={error} />
      {data && (
        <>
          <p className="text-sm text-muted-foreground">
            {data.issues.length} observaciones. Los comprobantes pendientes no
            se incluyen como transacciones definitivas.
          </p>
          <IssuesTable
            key={`${severity}-${type}-${query}`}
            issues={data.issues}
          />
        </>
      )}
    </div>
  );
}
