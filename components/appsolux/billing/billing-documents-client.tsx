"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSearch,
  Loader2,
  MoreHorizontal,
  X,
} from "lucide-react";

import { SriCancellationAction, SriCancellationModal } from "@/components/appsolux/sri/sri-cancellation-modal";
import { SriDownloadButton } from "@/components/appsolux/sri/sri-download-button";
import { canRequestSriCancellation, sriCancellationLabel } from "@/lib/sri-cancellation-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DocumentExportItem } from "@/lib/core/billing/billing-documents-query";
import {
  DocumentsGlyph,
  SubtotalGlyph,
  IvaGlyph,
  TotalGlyph,
  ExportGlyph,
  NewSaleGlyph,
  PdfExportGlyph,
  ExcelExportGlyph,
  XmlExportGlyph,
} from "@/components/appsolux/billing/document-icons";

type FilterKey = "all" | "receipt" | "sri" | "credit_note" | "debit_note" | "authorized" | "pending" | "rejected" | "canceled";

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "Todos" },
  { key: "receipt", label: "Recibos" },
  { key: "sri", label: "Facturas SRI" },
  { key: "credit_note", label: "Notas de crédito" },
  { key: "debit_note", label: "Notas de débito" },
  { key: "authorized", label: "Autorizados" },
  { key: "pending", label: "Pendientes" },
  { key: "rejected", label: "Rechazados" },
  { key: "canceled", label: "Cancelados" },
];

const QUICK_DATES: Array<{ key: string; label: string }> = [
  { key: "all", label: "Todas" },
  { key: "today", label: "Hoy" },
  { key: "week", label: "Esta semana" },
  { key: "month", label: "Este mes" },
  { key: "year", label: "Este año" },
];

function getQuickDateRange(key: string): { from: string; to: string } {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Guayaquil" }));
  const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = fmt(now);
  if (key === "today") return { from: today, to: today };
  if (key === "week") {
    const day = now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - ((day === 0 ? 7 : day) - 1));
    return { from: fmt(monday), to: today };
  }
  if (key === "month") return { from: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`, to: today };
  if (key === "year") return { from: `${now.getFullYear()}-01-01`, to: today };
  return { from: "", to: "" };
}

function money(value: string | null) {
  return value === null ? "—" : `$${Number(value).toFixed(2)}`;
}

function dateParts(value: string | null) {
  if (!value) return { date: "—", time: "" };
  const date = new Date(value);
  return {
    date: date.toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" }),
    time: date.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" }),
  };
}

function sriTone(status: string | null) {
  if (status === "AUTHORIZED") return "bg-emerald-50 text-emerald-700";
  if (status === "REJECTED" || status === "VALIDATION_ERROR") return "bg-red-50 text-red-700";
  if (status === "CANCELLED") return "bg-slate-100 text-slate-500";
  return "bg-amber-50 text-amber-700";
}

function paymentTone(status: string | null) {
  return status === "paid" ? "text-emerald-700" : status === "canceled" ? "text-slate-500" : "text-amber-700";
}

function cancellationTone(status: string) {
  if (status === "CONFIRMED") return "bg-slate-100 text-slate-600";
  if (status === "FAILED" || status === "NOT_ELIGIBLE") return "bg-red-50 text-red-700";
  if (status === "HUMAN_VERIFICATION_REQUIRED") return "bg-orange-50 text-orange-700";
  return "bg-amber-50 text-amber-700";
}

type SummaryData = {
  totalDocuments: number;
  subtotalVentas: string;
  ivaGenerado: string;
  totalVentas: string;
};

type FilterOption = { id: string; code: string; name: string };
type FiltersData = {
  establishments: FilterOption[];
  issuePoints: (FilterOption & { establishmentId: string })[];
};

const SRI_PAYMENT_OPTIONS: Array<{ code: string; label: string }> = [
  { code: "01", label: "Sin sistema financiero" },
  { code: "16", label: "Tarjeta de débito" },
  { code: "19", label: "Tarjeta de crédito" },
  { code: "20", label: "Otros con sistema financiero" },
  { code: "17", label: "Dinero electrónico" },
  { code: "18", label: "Tarjeta prepago" },
  { code: "15", label: "Compensación de deudas" },
  { code: "21", label: "Endoso de títulos" },
];

function Actions({ doc, onRequested }: { doc: DocumentExportItem; onRequested: (id: string) => void }) {
  const [showCancellation, setShowCancellation] = useState(false);
  const [open, setOpen] = useState(false);
  const primary = doc.sriDetailHref ?? doc.saleDetailHref;
  const signed = Boolean(doc.sriDocumentId && ["SIGNED", "SENT", "AUTHORIZED", "REJECTED"].includes(doc.sriStatus ?? ""));
  const canCheck = Boolean(doc.sriDetailHref && doc.accessKey && ["SIGNED", "SENT", "REJECTED"].includes(doc.sriStatus ?? ""));

  return (
    <div className="relative flex items-center justify-end gap-1">
      <Button asChild={Boolean(primary)} variant="outline" size="sm" className="rounded-lg">
        {primary ? <Link href={primary}><Eye className="mr-1 h-4 w-4" />Ver</Link> : <span>Ver</span>}
      </Button>
      <Button variant="ghost" size="icon" onClick={() => setOpen((v) => !v)} aria-label="Más acciones" aria-expanded={open}>
        <MoreHorizontal className="h-4 w-4" />
      </Button>
      {open ? (
        <div className="absolute right-0 top-10 z-20 w-56 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-xl">
          {doc.saleDetailHref ? <Link href={doc.saleDetailHref} className="block rounded-lg px-3 py-2 text-sm hover:bg-violet-50">Ver venta</Link> : null}
          {doc.sriDetailHref ? <Link href={doc.sriDetailHref} className="block rounded-lg px-3 py-2 text-sm hover:bg-violet-50">Ver factura SRI</Link> : null}
          {!doc.sriDocumentId ? <SriDownloadButton href={`/api/basic/sales/${doc.id}/download-receipt`} label="Descargar recibo PDF" icon="receipt" className="flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-violet-50" /> : null}
          {signed ? <SriDownloadButton href={`/api/sri/documents/${doc.sriDocumentId}/download-signed-xml`} label="Descargar XML firmado" icon="download" className="flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-violet-50" /> : null}
          {doc.sriStatus === "AUTHORIZED" && doc.sriDocumentId ? (
            <>
              <SriDownloadButton href={`/api/sri/documents/${doc.sriDocumentId}/download-authorized-xml`} label="Descargar XML autorizado" icon="file-check" className="flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-violet-50" />
              <SriDownloadButton href={`/api/sri/documents/${doc.sriDocumentId}/download-ride`} label="Descargar RIDE" icon="file-text" className="flex w-full items-center rounded-lg px-3 py-2 text-sm hover:bg-violet-50" />
            </>
          ) : null}
          {doc.sriDocumentId ? <SriCancellationAction sriStatus={doc.sriStatus} cancellationStatus={doc.cancellationStatus} documentType={doc.documentType === "Factura" ? "INVOICE" : doc.documentType} onClick={() => { setOpen(false); setShowCancellation(true); }} /> : null}
          {canCheck ? <Link href={doc.sriDetailHref!} className="block rounded-lg px-3 py-2 text-sm hover:bg-violet-50">Consultar autorización</Link> : null}
        </div>
      ) : null}
      {showCancellation && doc.sriDocumentId ? (
        <SriCancellationModal
          sriDocumentId={doc.sriDocumentId}
          onClose={() => setShowCancellation(false)}
          onSuccess={() => { setShowCancellation(false); onRequested(doc.id); }}
        />
      ) : null}
    </div>
  );
}

export function BillingDocumentStatus({ doc }: { doc: DocumentExportItem }) {
  return (
    <div className="space-y-1">
      <p className={`text-xs font-medium ${paymentTone(doc.paymentStatus)}`}>
        Pago: {doc.paymentStatusLabel ?? "No aplica"}
      </p>
      {doc.sriStatus ? (
        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${sriTone(doc.sriStatus)}`}>
          SRI: {doc.sriStatusLabel ?? doc.sriStatus}
        </span>
      ) : (
        <p className="text-xs text-slate-400">SRI: —</p>
      )}
      {doc.sriStatus === "REJECTED" ? (
        <p className="max-w-40 truncate text-[11px] text-red-600">{doc.rejectionMessage ?? "Documento devuelto por SRI"}</p>
      ) : null}
      {doc.cancellationStatus && doc.cancellationStatus !== "CANCELLED_BY_USER" ? (
        <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${cancellationTone(doc.cancellationStatus)}`}>
          {sriCancellationLabel(doc.sriStatus, doc.cancellationStatus)}
        </span>
      ) : null}
    </div>
  );
}

type ExportScope = "filtered" | "all";

export function BillingDocumentsClient({
  items,
  page,
  totalPages,
  totalItems,
  currentFilter,
  search,
  from,
  to,
  perPage,
  sort,
  basePath,
  posPath,
  establishment = "",
  issuePoint = "",
  paymentMethod = "",
}: {
  items: DocumentExportItem[];
  page: number;
  totalPages: number;
  totalItems: number;
  currentFilter: FilterKey;
  search: string;
  from: string;
  to: string;
  perPage: number;
  sort: "date" | "total";
  basePath: string;
  posPath: string;
  establishment?: string;
  issuePoint?: string;
  paymentMethod?: string;
}) {
  const router = useRouter();

  const [requestedDocs, setRequestedDocs] = useState<Map<string, DocumentExportItem>>(() => new Map());
  const [showExport, setShowExport] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState("");
  const [exportScope, setExportScope] = useState<ExportScope>("filtered");
  const [exportCount, setExportCount] = useState<number | null>(null);
  const [showMoreFilters, setShowMoreFilters] = useState(false);

  const [summary, setSummary] = useState<SummaryData | null>(null);
  const [filtersData, setFiltersData] = useState<FiltersData | null>(null);

  useEffect(() => {
    fetch("/api/facturacion/documents/summary?mode=filters")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data) setFiltersData(data); })
      .catch(() => {});
  }, []);

  const visibleItems = items.map((doc) =>
    requestedDocs.get(doc.id) === doc && canRequestSriCancellation(doc.sriStatus, doc.cancellationStatus)
      ? { ...doc, cancellationStatus: "QUEUED", cancellationStatusLabel: "Anulación en cola" }
      : doc,
  );

  function onRequested(id: string) {
    const currentDoc = items.find((doc) => doc.id === id);
    if (currentDoc) setRequestedDocs((current) => new Map(current).set(id, currentDoc));
    router.refresh();
  }

  function hrefFor(updates: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();
    const values: Record<string, string | number | undefined> = {
      q: search || undefined,
      from: from || undefined,
      to: to || undefined,
      perPage,
      sort,
      type: currentFilter,
      establishment: establishment || undefined,
      issuePoint: issuePoint || undefined,
      paymentMethod: paymentMethod || undefined,
      page,
      ...updates,
    };
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== "all" && value !== 1 && !(key === "perPage" && value === 10) && !(key === "sort" && value === "date"))
        params.set(key, String(value));
    });
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  const buildExportParams = useCallback((scopeOverride?: ExportScope) => {
    const params = new URLSearchParams();
    const scope = scopeOverride ?? exportScope;
    if (scope === "filtered") {
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (search) params.set("q", search);
      if (currentFilter !== "all") params.set("type", currentFilter);
      if (establishment) params.set("establishmentId", establishment);
      if (issuePoint) params.set("issuePointId", issuePoint);
      if (paymentMethod) params.set("paymentMethod", paymentMethod);
    }
    return params;
  }, [exportScope, from, to, search, currentFilter, establishment, issuePoint, paymentMethod]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (search) params.set("q", search);
    if (currentFilter !== "all") params.set("type", currentFilter);
    if (establishment) params.set("establishmentId", establishment);
    if (issuePoint) params.set("issuePointId", issuePoint);
    if (paymentMethod) params.set("paymentMethod", paymentMethod);
    fetch(`/api/facturacion/documents/summary?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data) setSummary(data); })
      .catch(() => {});
  }, [from, to, search, currentFilter, establishment, issuePoint, paymentMethod]);

  const fetchExportCount = useCallback((scopeOverride?: ExportScope) => {
    setExportCount(null);
    const params = buildExportParams(scopeOverride);
    params.set("countOnly", "1");
    fetch(`/api/facturacion/documents/export?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (data?.count != null) setExportCount(data.count); })
      .catch(() => {});
  }, [buildExportParams]);

  async function triggerExport(format: string) {
    setExporting(format);
    setExportMsg("");
    try {
      const params = buildExportParams();
      params.set("format", format);
      const res = await fetch(`/api/facturacion/documents/export?${params}`);
      if (!res.ok) {
        setExportMsg("Error al exportar.");
        return;
      }
      const count = res.headers.get("X-Export-Count");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("content-disposition");
      a.download = disposition?.match(/filename="?(.+?)"?$/)?.[1] ?? `documentos.${format === "xlsx" ? "xlsx" : format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (count) setExportMsg(`${count} documento(s) exportado(s) en ${format.toUpperCase()}.`);
    } catch {
      setExportMsg("Error de conexión al exportar.");
    } finally {
      setExporting(null);
    }
  }

  const filterLabel = FILTERS.find((f) => f.key === currentFilter)?.label ?? "Todos";

  return (
    <div className="space-y-4">
      {/* ── Toolbar ─────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-10 gap-2 rounded-xl border-slate-200 px-4 text-sm font-semibold"
          onClick={() => { setShowExport(true); fetchExportCount(); }}
        >
          <ExportGlyph size={18} />
          Exportar
        </Button>
        <Button asChild size="sm" className="h-10 gap-2 rounded-xl bg-facturom-primary px-4 text-sm font-semibold hover:bg-facturom-primary-soft">
          <Link href={posPath}>
            <NewSaleGlyph size={18} className="text-white" />
            Nueva venta
          </Link>
        </Button>
      </div>

      {/* ── Summary cards ───────────────────────────────────── */}
      <section className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <SummaryCard
          icon={<DocumentsGlyph size={22} />}
          label="Total documentos"
          value={summary ? String(summary.totalDocuments) : String(totalItems)}
          tone="violet"
        />
        <SummaryCard
          icon={<SubtotalGlyph size={22} />}
          label="Subtotal ventas"
          value={summary ? `$${Number(summary.subtotalVentas).toFixed(2)}` : "—"}
          tone="blue"
        />
        <SummaryCard
          icon={<IvaGlyph size={22} />}
          label="IVA generado"
          value={summary ? `$${Number(summary.ivaGenerado).toFixed(2)}` : "—"}
          tone="amber"
        />
        <SummaryCard
          icon={<TotalGlyph size={22} />}
          label="Total ventas"
          value={summary ? `$${Number(summary.totalVentas).toFixed(2)}` : "—"}
          tone="emerald"
        />
      </section>

      {/* ── Quick date filters ──────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_DATES.map((qd) => {
          const range = qd.key === "all" ? { from: "", to: "" } : getQuickDateRange(qd.key);
          const isActive = qd.key === "all" ? !from && !to : from === range.from && to === range.to;
          return (
            <Link
              key={qd.key}
              href={hrefFor({ from: range.from || undefined, to: range.to || undefined, page: undefined })}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                isActive ? "bg-[#FF0099] text-white" : "border border-slate-200 bg-white text-slate-500 hover:border-slate-300"
              }`}
            >
              {qd.label}
            </Link>
          );
        })}
      </div>

      {/* ── Search + filter form ────────────────────────────── */}
      <form className="rounded-[22px] border border-slate-200 bg-slate-50/70 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_150px_150px_100px_130px_auto]">
          <Input name="q" defaultValue={search} placeholder="Cliente, identificación, número, autorización o clave" />
          <Input name="from" type="date" defaultValue={from} aria-label="Desde" />
          <Input name="to" type="date" defaultValue={to} aria-label="Hasta" />
          <select
            name="perPage"
            defaultValue={String(perPage)}
            aria-label="Resultados por página"
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
          >
            <option value="10">10 filas</option>
            <option value="25">25 filas</option>
            <option value="50">50 filas</option>
            <option value="100">100 filas</option>
          </select>
          <select
            name="sort"
            defaultValue={sort}
            aria-label="Orden"
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
          >
            <option value="date">Más recientes</option>
            <option value="total">Mayor total</option>
          </select>
          <input type="hidden" name="type" value={currentFilter} />
          <Button className="bg-facturom-primary hover:bg-facturom-primary-soft">Buscar</Button>
        </div>

        {/* Type filter chips */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => (
            <Button
              key={filter.key}
              asChild
              variant={currentFilter === filter.key ? "default" : "outline"}
              size="sm"
              className={
                currentFilter === filter.key
                  ? "rounded-full bg-facturom-primary hover:bg-facturom-primary-soft"
                  : "rounded-full"
              }
            >
              <Link href={hrefFor({ type: filter.key, page: undefined })}>{filter.label}</Link>
            </Button>
          ))}
        </div>

        {/* More filters (expandable) */}
        <button
          type="button"
          onClick={() => setShowMoreFilters((v) => !v)}
          className="mt-2 flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition ${showMoreFilters ? "rotate-180" : ""}`} />
          {showMoreFilters ? "Menos filtros" : "Más filtros"}
        </button>
        {showMoreFilters && (
          <div className="mt-2 grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-500">Establecimiento</label>
              <select name="establishment" defaultValue={establishment} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="">Todos</option>
                {filtersData?.establishments.map((e) => (
                  <option key={e.id} value={e.id}>{e.code} — {e.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Punto de emisión</label>
              <select name="issuePoint" defaultValue={issuePoint} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="">Todos</option>
                {filtersData?.issuePoints.map((ip) => (
                  <option key={ip.id} value={ip.id}>{ip.code} — {ip.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">Forma de pago</label>
              <select name="paymentMethod" defaultValue={paymentMethod} className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm">
                <option value="">Todas</option>
                {SRI_PAYMENT_OPTIONS.map((pm) => (
                  <option key={pm.code} value={pm.code}>{pm.label}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </form>

      {/* ── Desktop table ───────────────────────────────────── */}
      <div className="hidden overflow-x-auto rounded-[22px] border border-slate-200 bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-[#000345] text-[11px] uppercase tracking-[.14em] text-white">
            <tr>
              <th className="px-5 py-4">Emisión</th>
              <th>Documento</th>
              <th>Cliente</th>
              <th className="text-right">Subtotal</th>
              <th className="text-right">IVA</th>
              <th className="text-right">Total</th>
              <th>Estado</th>
              <th className="sticky right-0 bg-[#000345] pr-5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleItems.map((doc) => {
              const issued = dateParts(doc.issuedAt);
              return (
                <tr key={doc.id} className="transition-colors hover:bg-violet-50/35">
                  <td className="px-5 py-4">
                    <p className="font-medium text-slate-800">{issued.date}</p>
                    <p className="text-xs text-slate-400">{issued.time}</p>
                  </td>
                  <td>
                    <p className="font-semibold text-slate-950">{doc.documentType}</p>
                    <p className="font-mono text-xs text-slate-500">{doc.displayNumber ?? `REC-${doc.id.slice(-8).toUpperCase()}`}</p>
                    {doc.environment ? <p className="text-[11px] text-slate-400">{doc.environment === "TEST" ? "Pruebas" : "Producción"}</p> : null}
                  </td>
                  <td>
                    <p className="max-w-56 truncate font-medium">{doc.customerName ?? "Consumidor Final"}</p>
                    <p className="text-xs text-slate-400">{doc.customerIdentification ?? (doc.customerName ? "Sin identificación" : "9999999999999")}</p>
                  </td>
                  <td className="text-right font-mono text-sm text-slate-700">{money(doc.subtotal)}</td>
                  <td className="text-right font-mono text-sm text-slate-700">{money(doc.taxTotal)}</td>
                  <td className="text-right font-mono text-base font-bold text-slate-950">{money(doc.total)}</td>
                  <td><BillingDocumentStatus doc={doc} /></td>
                  <td className="sticky right-0 bg-white pr-5">
                    <Actions doc={doc} onRequested={onRequested} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Mobile cards ────────────────────────────────────── */}
      <div className="space-y-3 md:hidden">
        {visibleItems.map((doc) => {
          const issued = dateParts(doc.issuedAt);
          return (
            <article key={doc.id} className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{doc.documentType}</p>
                  <p className="mt-1 font-mono text-sm font-semibold">{doc.displayNumber ?? `REC-${doc.id.slice(-8).toUpperCase()}`}</p>
                </div>
                <BillingDocumentStatus doc={doc} />
              </div>
              <div className="my-3 border-t border-slate-100 pt-3">
                <p className="font-medium">{doc.customerName ?? "Consumidor Final"}</p>
                <p className="text-xs text-slate-500">{issued.date} · {issued.time}</p>
              </div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-xl font-black">{money(doc.total)}</p>
                <Actions doc={doc} onRequested={onRequested} />
              </div>
            </article>
          );
        })}
      </div>

      {/* ── Empty state ─────────────────────────────────────── */}
      {items.length === 0 ? (
        <div className="py-12 text-center text-sm text-slate-500">
          <FileSearch className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          No hay documentos que coincidan con los filtros.
        </div>
      ) : null}

      {/* ── Pagination ──────────────────────────────────────── */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div>
          <p className="text-xs text-slate-500">
            {totalItems === 0
              ? "0 documentos"
              : `${(page - 1) * perPage + 1}–${Math.min(page * perPage, totalItems)} de ${totalItems} documentos`}
          </p>
        </div>
        <p className="text-center text-sm font-semibold text-slate-700">Página {page} de {totalPages}</p>
        <div className="flex justify-end gap-2">
          <Button
            asChild={page > 1}
            variant="outline"
            size="sm"
            disabled={page <= 1}
            className="disabled:text-slate-300"
          >
            {page > 1 ? (
              <Link href={hrefFor({ page: page - 1 })}><ChevronLeft className="h-4 w-4" />Anterior</Link>
            ) : (
              <span><ChevronLeft className="h-4 w-4" />Anterior</span>
            )}
          </Button>
          <Button
            asChild={page < totalPages}
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            className="border-facturom-primary/25 text-facturom-primary disabled:border-slate-200 disabled:text-slate-300"
          >
            {page < totalPages ? (
              <Link href={hrefFor({ page: page + 1 })}>Siguiente<ChevronRight className="h-4 w-4" /></Link>
            ) : (
              <span>Siguiente<ChevronRight className="h-4 w-4" /></span>
            )}
          </Button>
        </div>
      </div>

      {/* ── Export modal ────────────────────────────────────── */}
      {showExport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={(e) => { if (e.target === e.currentTarget) setShowExport(false); }}>
          <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Exportar documentos</h3>
              <button type="button" onClick={() => setShowExport(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {/* Filter summary */}
            <div className="mb-4 space-y-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <p><span className="font-medium">Rango:</span> {from || "inicio"} — {to || "actual"}</p>
              <p><span className="font-medium">Filtro:</span> {filterLabel}</p>
              {search && <p><span className="font-medium">Búsqueda:</span> {search}</p>}
            </div>

            {/* Scope selector */}
            <div className="mb-4">
              <p className="mb-2 text-sm font-medium text-slate-700">Alcance de exportación</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { setExportScope("filtered"); fetchExportCount("filtered"); }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    exportScope === "filtered" ? "border-[#FF0099] bg-[#FF0099]/5 text-[#FF0099]" : "border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  Solo filtrados
                </button>
                <button
                  type="button"
                  onClick={() => { setExportScope("all"); fetchExportCount("all"); }}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    exportScope === "all" ? "border-[#FF0099] bg-[#FF0099]/5 text-[#FF0099]" : "border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  Todos los documentos
                </button>
              </div>
            </div>

            {/* Count preview */}
            <div className="mb-4 rounded-lg bg-violet-50 px-3 py-2 text-center text-sm font-semibold text-violet-800">
              {exportCount !== null ? (
                `${exportCount.toLocaleString("es-EC")} documento(s) a exportar`
              ) : (
                <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Contando documentos…</span>
              )}
            </div>

            {/* Format buttons */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => triggerExport("pdf")}
                disabled={exporting !== null || exportCount === 0}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-40"
              >
                {exporting === "pdf" ? <Loader2 className="h-6 w-6 animate-spin" /> : <PdfExportGlyph size={24} />}
                PDF
              </button>
              <button
                type="button"
                onClick={() => triggerExport("xlsx")}
                disabled={exporting !== null || exportCount === 0}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-40"
              >
                {exporting === "xlsx" ? <Loader2 className="h-6 w-6 animate-spin" /> : <ExcelExportGlyph size={24} />}
                Excel
              </button>
              <button
                type="button"
                onClick={() => triggerExport("xml")}
                disabled={exporting !== null || exportCount === 0}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-50 disabled:opacity-40"
              >
                {exporting === "xml" ? <Loader2 className="h-6 w-6 animate-spin" /> : <XmlExportGlyph size={24} />}
                XML
              </button>
            </div>

            {/* Export feedback */}
            {exportMsg && (
              <p className="mt-3 text-center text-sm text-emerald-700">{exportMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "violet" | "blue" | "amber" | "emerald";
}) {
  const colors = {
    violet: "text-violet-700",
    blue: "text-blue-700",
    amber: "text-amber-700",
    emerald: "text-emerald-700",
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <span className={colors[tone]}>{icon}</span>
      <div>
        <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
        <p className="text-lg font-black text-slate-950">{value}</p>
      </div>
    </div>
  );
}
