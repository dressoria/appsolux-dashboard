"use client";

import { useState } from "react";
import { BlobButton } from "@/components/ui/blob-button";
import type { TalonResumen, TalonRow, RetencionIvaRow, RetencionFuenteRow, GastoRow } from "@/lib/core/sri-tax/ats-talon-data";
import { TAX_REPORT_FOOTER } from "@/lib/core/sri-tax/ats-summary";
import type { DocTypeFilter } from "./tax-center-client";
import { currency, downloadResponse, LoadingError, Notice, useTaxResource } from "./tax-ui";

type Tab = "ventas" | "compras" | "retencion" | "gastos";
const TABS: { id: Tab; label: string }[] = [
  { id: "ventas", label: "Ventas" },
  { id: "compras", label: "Compras" },
  { id: "retencion", label: "Retención en la fuente" },
  { id: "gastos", label: "Gastos resumen" },
];

const hd = "bg-[#000345] text-white text-xs font-semibold px-3 py-2";
const hdR = `${hd} text-right`;
const td = "px-3 py-1.5 text-sm";
const tdR = `${td} text-right tabular-nums`;
const tdCas = `${td} text-[#FF0099] font-mono text-xs`;
const totalRow = "bg-gray-100 font-semibold";

function SummaryTable({ rows }: { rows: TalonRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[600px] border-collapse text-left">
        <thead>
          <tr>
            <th className={hd}>Descripción</th>
            <th className={hd}>Casilleros</th>
            <th className={hdR}>Valor bruto</th>
            <th className={hdR}>Valor neto</th>
            <th className={hdR}>Impuesto generado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-b ${r.isTotal ? totalRow : ""}`}>
              <td className={td}>{r.description}</td>
              <td className={tdCas}>{r.casilleros}</td>
              <td className={tdR}>{currency(r.bruto)}</td>
              <td className={tdR}>{currency(r.neto)}</td>
              <td className={tdR}>{currency(r.impuesto)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RetencionIvaTable({ rows, title }: { rows: RetencionIvaRow[]; title: string }) {
  if (!rows.length) return null;
  return (
    <div className="mt-4 overflow-x-auto">
      <h4 className="mb-1 text-sm font-semibold">{title}</h4>
      <table className="w-full max-w-lg border-collapse text-left">
        <thead>
          <tr>
            <th className={hd}>Porcentaje</th>
            <th className={hdR}>Base imponible</th>
            <th className={hdR}>Valor retenido</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b">
              <td className={td}>{r.porcentaje}</td>
              <td className={tdR}>{currency(r.base)}</td>
              <td className={tdR}>{currency(r.retenido)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RetencionFuenteTable({ rows, totalBase, totalRetenido }: { rows: RetencionFuenteRow[]; totalBase?: string; totalRetenido?: string }) {
  if (!rows.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr>
            <th className={hd}>Código</th>
            <th className={hd}>Descripción</th>
            <th className={hdR}>Base imponible</th>
            <th className={hdR}>Valor retenido</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b">
              <td className={`${td} font-mono text-xs`}>{r.codigo}</td>
              <td className={td}>{r.descripcion}</td>
              <td className={tdR}>{currency(r.baseImponible)}</td>
              <td className={tdR}>{currency(r.valorRetenido)}</td>
            </tr>
          ))}
          {totalBase && (
            <tr className={totalRow}>
              <td className={td} colSpan={2}>Total</td>
              <td className={tdR}>{currency(totalBase)}</td>
              <td className={tdR}>{currency(totalRetenido)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function GastosTable({ data }: { data: TalonResumen["gastosResumen"] }) {
  const { rateColumns, rows, totals } = data;

  function renderRow(row: GastoRow, idx: number) {
    return (
      <tr key={idx} className={`border-b ${row.isTotal ? totalRow : ""}`}>
        <td className={`${td} whitespace-nowrap`}>{row.cuenta}</td>
        {rateColumns.map((r) => (
          <td key={r} className={tdR}>{currency(row.byRate[r] ?? "0.00")}</td>
        ))}
        <td className={tdR}>{currency(row.noObjeto)}</td>
        <td className={tdR}>{currency(row.exento)}</td>
        <td className={tdR}>{currency(row.iva)}</td>
        <td className={`${tdR} font-semibold`}>{currency(row.total)}</td>
      </tr>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr>
            <th className={hd}>Cuenta</th>
            {rateColumns.map((r) => (
              <th key={r} className={hdR}>{r}%</th>
            ))}
            <th className={hdR}>No objeto</th>
            <th className={hdR}>Exento</th>
            <th className={hdR}>IVA</th>
            <th className={hdR}>Total</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => renderRow(row, i))}
          {renderRow(totals, rows.length)}
        </tbody>
      </table>
    </div>
  );
}

function VentasTab({ data }: { data: TalonResumen["ventas"] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Resumen de ventas y otras operaciones</h3>
      <SummaryTable rows={data.resumen} />
      <div className="flex flex-wrap gap-4 text-sm">
        <span>Comprobantes emitidos: <strong>{data.emitidos}</strong></span>
        <span>Anulados: <strong>{data.anulados}</strong></span>
        <span>Pendientes: <strong>{data.pendientes}</strong></span>
      </div>
      <RetencionIvaTable rows={data.retencionesIva} title="Retenciones de IVA" />
      {data.retencionesFuente.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-1 text-sm font-semibold">Retenciones en la fuente (informativa)</h4>
          <RetencionFuenteTable rows={data.retencionesFuente} />
        </div>
      )}
      {data.sinDatosRetenciones && (
        <p className="text-xs text-muted-foreground">
          Retenciones recibidas de terceros no disponibles automáticamente. Consulte SRI en línea.
        </p>
      )}
    </div>
  );
}

function ComprasTab({ data }: { data: TalonResumen["compras"] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Resumen de adquisiciones y pagos del período</h3>
      <SummaryTable rows={data.resumen} />
      <div className="flex flex-wrap gap-4 text-sm">
        <span>Comprobantes recibidos: <strong>{data.recibidos}</strong></span>
        <span>Notas de crédito: <strong>{data.notasCredito}</strong></span>
      </div>
      <RetencionIvaTable rows={data.retencionesIva} title="Retenciones de IVA emitidas" />
    </div>
  );
}

function RetencionTab({ data }: { data: TalonResumen["retencionesFuente"] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Retención en la fuente</h3>
      {data.rows.length ? (
        <RetencionFuenteTable
          rows={data.rows}
          totalBase={data.totalBase}
          totalRetenido={data.totalRetenido}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Sin retenciones en la fuente registradas en el período.
        </p>
      )}
    </div>
  );
}

function GastosTab({ data }: { data: TalonResumen["gastosResumen"] }) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Gastos resumen por cuenta contable</h3>
      {data.rows.length ? (
        <GastosTable data={data} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Sin compras registradas o sin categorías contables asignadas.
        </p>
      )}
    </div>
  );
}

export function AtsTalonClient({
  query,
  revision = 0,
}: {
  query: string;
  revision?: number;
  docFilter?: DocTypeFilter;
}) {
  const [tab, setTab] = useState<Tab>("ventas");
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { data, loading, error } = useTaxResource<TalonResumen>(
    `/api/sri-tax/ats/summary?${query}&revision=${revision}`,
  );

  async function downloadXml() {
    setBusy(true);
    setExportError(null);
    try {
      await downloadResponse(
        await fetch(`/api/sri-tax/ats/xml?${query}`),
        `ATS_${data?.company?.ruc ?? "empresa"}_${data?.period.key}.xml`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Error al descargar.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadPdf() {
    setBusy(true);
    setExportError(null);
    try {
      await downloadResponse(
        await fetch(`/api/sri-tax/ats/summary?${query}&format=pdf`),
        `ATS_Talon_Resumen_${data?.company?.ruc ?? "empresa"}_${data?.period.key}.pdf`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Error al descargar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <LoadingError loading={loading} error={error} />
      {exportError && <Notice error>{exportError}</Notice>}
      {data && (
        <>
          <div className="rounded-lg border bg-white">
            <div className="border-b px-4 py-3">
              <h2 className="text-lg font-semibold">Talón resumen ATS</h2>
              <div className="mt-1 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">
                  {data.company?.legalName ?? "Empresa por completar"}
                </span>
                {" · RUC "}
                {data.company?.ruc ?? "Por completar"}
                {data.company?.address && ` · ${data.company.address}`}
              </div>
              <p className="text-xs text-muted-foreground">
                {data.period.label} · {data.period.frequency === "MONTHLY" ? "Mensual" : "Semestral"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2">
              <BlobButton
                disabled={busy || !data.canDownloadXml}
                onClick={downloadXml}
              >
                Descargar ATS (XML)
              </BlobButton>
              <BlobButton disabled={busy} onClick={downloadPdf}>
                Descargar Talón resumen (PDF)
              </BlobButton>
              {!data.canDownloadXml && data.domainStatus !== "DOMAIN_VALIDATION_OK" && (
                <span className="text-xs text-red-600">Corrija errores para habilitar XML.</span>
              )}
            </div>

            <div className="flex border-b">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${
                    tab === t.id
                      ? "border-b-2 border-[#FF0099] bg-[#000345] text-white"
                      : "text-[#000345] hover:bg-[#000345]/5"
                  }`}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-4">
              {tab === "ventas" && <VentasTab data={data.ventas} />}
              {tab === "compras" && <ComprasTab data={data.compras} />}
              {tab === "retencion" && <RetencionTab data={data.retencionesFuente} />}
              {tab === "gastos" && <GastosTab data={data.gastosResumen} />}
            </div>
          </div>

          {data.issues.some((i) => i.severity === "ERROR") && (
            <Notice error>
              {data.issues.filter((i) => i.severity === "ERROR").length} error(es) detectados. Revise la información antes de exportar.
            </Notice>
          )}

          <p className="text-xs text-muted-foreground">{TAX_REPORT_FOOTER}</p>
        </>
      )}
    </div>
  );
}
