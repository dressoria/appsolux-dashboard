"use client";

import { useState } from "react";
import Link from "next/link";
import { BlobButton } from "@/components/ui/blob-button";
import { atsPreparationState } from "@/lib/core/sri-tax/ui-state";
import { TaxDiagnostics } from "./tax-diagnostics";
import type { AtsPeriodData } from "@/lib/core/sri-tax/ats-data";
import { TAX_REPORT_FOOTER } from "@/lib/core/sri-tax/ats-summary";
import type { DocTypeFilter } from "./tax-center-client";
import {
  currency,
  downloadResponse,
  LoadingError,
  Metric,
  Notice,
  Pager,
  TYPE_LABELS,
  useTaxResource,
} from "./tax-ui";

function filterDocs(
  docs: AtsPeriodData["sales"],
  filter: DocTypeFilter,
): AtsPeriodData["sales"] {
  if (filter === "ALL") return docs;
  if (filter === "ELECTRONIC") return docs.filter((d) => !!d.accessKey);
  return docs.filter((d) => !d.accessKey);
}

export function AtsReportClient({
  query,
  summary,
  revision = 0,
  docFilter = "ALL",
}: {
  query: string;
  summary: boolean;
  revision?: number;
  docFilter?: DocTypeFilter;
}) {
  const [reviewed, setReviewed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { data, loading, error } = useTaxResource<AtsPeriodData>(
    `/api/sri-tax/ats/preview?${query}&revision=${revision}&attempt=${attempt}`,
  );
  const [exportError, setExportError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  async function download() {
    setBusy(true);
    setExportError(null);
    try {
      await downloadResponse(
        await fetch(`/api/sri-tax/ats/xml?${query}`),
        `ATS_${data?.company?.ruc ?? "empresa"}_${data?.period.key}.xml`,
      );
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : "Error al descargar.",
      );
    } finally {
      setBusy(false);
    }
  }

  const allDocs = data
    ? [
        ...data.purchases,
        ...data.sales,
        ...data.withholdings,
        ...data.cancelled,
      ]
    : [];
  const docs = filterDocs(allDocs, docFilter);
  const state = data ? atsPreparationState(data) : null;

  return (
    <div className="space-y-5">
      <LoadingError loading={loading} error={error} />
      {exportError && <Notice error>{exportError}</Notice>}
      {data && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                {summary
                  ? "Talón resumen ATS"
                  : "Anexo Transaccional Simplificado"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {data.company?.legalName ?? "Empresa por completar"} · RUC{" "}
                {data.company?.ruc ?? "Por completar"} · {data.period.label}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <BlobButton
                disabled={loading}
                onClick={() => {
                  setReviewed(true);
                  setAttempt((v) => v + 1);
                }}
              >
                Revisar ATS
              </BlobButton>
              <BlobButton
                disabled={busy || loading || !state?.canDownloadXml}
                onClick={download}
              >
                Generar ATS
              </BlobButton>
            </div>
          </div>

          {!data.hasInformation && (
            <Notice>
              Sin transacciones definitivas en el período.
            </Notice>
          )}

          {reviewed && (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric
                  label="Ventas"
                  value={currency(data.totals.sales.base)}
                  detail={`${data.totals.sales.count} registros · IVA ${currency(data.totals.sales.iva)}`}
                />
                <Metric
                  label="Compras"
                  value={currency(data.totals.purchases.base)}
                  detail={`${data.totals.purchases.count} registros · IVA ${currency(data.totals.purchases.iva)}`}
                />
                <Metric
                  label="Retenciones emitidas"
                  value={currency(data.totals.withholdings.amount)}
                  detail={`${data.totals.withholdings.count} registros`}
                />
                <Metric
                  label="Anulados"
                  value={String(data.totals.cancelled.count)}
                />
              </div>

              {state && state.errors.length > 0 && (
                <Notice error>
                  <strong className="block">{state.title}</strong>
                  <span className="mt-1 block">{state.nextAction}</span>
                </Notice>
              )}

              <section className="grid gap-2 rounded-xl border p-4 text-sm">
                <h3 className="font-semibold">Validación</h3>
                <p>
                  Interna:{" "}
                  {data.domainStatus === "DOMAIN_VALIDATION_OK"
                    ? "OK"
                    : "Errores"}
                </p>
                <p>
                  XML:{" "}
                  {data.xmlStatus === "XML_GENERATED"
                    ? "Generado"
                    : "Pendiente"}
                </p>
                <p>
                  XSD:{" "}
                  {data.xsdStatus === "XSD_VALIDATED"
                    ? "OK"
                    : data.xsdStatus === "XSD_VALIDATION_ERROR"
                      ? "Error"
                      : "Pendiente"}
                </p>
              </section>

              <TaxDiagnostics issues={data.issues} />

              {!summary && (
                <section className="space-y-3">
                  <h3 className="font-semibold">
                    Registros ({docs.length})
                    {docFilter !== "ALL" && (
                      <span className="ml-2 text-sm font-normal text-muted-foreground">
                        Filtro: {docFilter === "ELECTRONIC" ? "Electrónicos" : "Físicos"}
                      </span>
                    )}
                  </h3>
                  {!docs.length ? (
                    <p className="text-sm text-muted-foreground">
                      No hay documentos para mostrar.
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto rounded-xl border">
                        <table className="w-full min-w-[700px] text-left text-sm">
                          <thead className="bg-muted/50">
                            <tr>
                              {[
                                "Operación",
                                "Documento",
                                "Tipo",
                                "Base",
                                "IVA",
                              ].map((h) => (
                                <th className="p-3" key={h}>
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {docs
                              .slice((page - 1) * 25, page * 25)
                              .map((d) => (
                                <tr className="border-t" key={d.id}>
                                  <td className="p-3">
                                    {d.direction === "SALE"
                                      ? "Emitido"
                                      : "Compra"}
                                  </td>
                                  <td className="p-3">
                                    <Link
                                      className="text-blue-600"
                                      href={d.href}
                                    >
                                      {d.number ?? d.id}
                                    </Link>
                                  </td>
                                  <td className="p-3">
                                    {TYPE_LABELS[d.type] ?? d.type}
                                    {d.status === "CANCELLED" && " · Anulado"}
                                  </td>
                                  <td className="p-3">
                                    {d.type === "CREDIT_NOTE" ? "−" : ""}
                                    {currency(d.base)}
                                  </td>
                                  <td className="p-3">
                                    {d.type === "CREDIT_NOTE" ? "−" : ""}
                                    {currency(d.iva)}
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                      <Pager
                        page={page}
                        totalPages={Math.ceil(docs.length / 25)}
                        setPage={setPage}
                      />
                    </>
                  )}
                </section>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">{TAX_REPORT_FOOTER}</p>
        </>
      )}
    </div>
  );
}
