"use client";

import Link from "next/link";
import { SalesAutomaticSyncView, type SalesCredentialView } from "@/components/appsolux/sri-tax/sales-automatic-sync-view";
import { useSyncJobs } from "@/components/appsolux/sri-tax/use-sync-jobs";
import { selectVisibleSyncJob } from "@/lib/core/sri-sync-presentation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Upload,
  Download,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Trash2,
  FileSpreadsheet,
  Clock,
  Search,
  Key,
  ChevronDown,
  Copy,
  Shield,
  FileText,
  History,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ── Types ────────────────────────────────────────────────────────────────────

type ConsolidatedItem = {
  id: string;
  source: string;
  documentType: string;
  documentNumber: string | null;
  accessKey: string | null;
  issueDate: string | null;
  customerName: string | null;
  customerIdentification: string | null;
  subtotal: number;
  taxTotal: number;
  total: number;
  status: string;
};

type Totals = {
  totalSales: number;
  totalAmount: number;
  facturomCount: number;
  facturomAmount: number;
  externalCount: number;
  externalAmount: number;
};

type DocumentPreview = {
  serie: string;
  documentType: string;
  accessKey: string | null;
  issueDate: string;
  customerName: string;
  customerIdentification: string;
  subtotal: number;
  tax: number;
  total: number;
  itemCount: number;
  status: "VALID" | "WARNING" | "ERROR" | "DUPLICATE";
  messages: string[];
};

type ImportPreview = {
  documents: DocumentPreview[];
  totalDocuments: number;
  totalRows: number;
  validDocuments: number;
  warningDocuments: number;
  errorDocuments: number;
  duplicateDocuments: number;
  totalAmount: number;
};

type Token = {
  id: string;
  tokenPrefix: string;
  source: string;
  label: string | null;
  enabled: boolean;
  lastUsedAt: string | null;
  createdAt: string;
};

type ImportMode = "HISTORICAL" | "MIGRATION" | "NEW_SALE";

type MigrationEffects = {
  inventory: boolean;
  receivables: boolean;
  collections: boolean;
  accounting: boolean;
};

type ImportResult = {
  imported: number;
  skipped: number;
  errors: string[];
  totalAmount: number;
  batchId?: string;
};

type BatchEntry = {
  id: string;
  fileName: string;
  sourceType: string;
  importMode?: string;
  status: string;
  totalRows: number;
  importedSales: number;
  skippedSales?: number;
  totalAmount: string;
  createdAt: string;
  completedAt: string | null;
  createdByName: string;
};

type Tab = "consolidated" | "import" | "automatic";
type ImportStep = "upload" | "mode" | "preview" | "result";

// ── Helpers ──────────────────────────────────────────────────────────────────

const money = (v: number) => `$${v.toFixed(2)}`;

const SOURCE_BADGES: Record<string, { label: string; className: string }> = {
  FACTUROM: { label: "Facturom", className: "bg-blue-50 text-blue-700 border-blue-200" },
  MANUAL_IMPORT: { label: "Archivo", className: "bg-slate-50 text-slate-700 border-slate-200" },
  LEGACY_IMPORT: { label: "Archivo", className: "bg-slate-50 text-slate-700 border-slate-200" },
  API: { label: "API", className: "bg-violet-50 text-violet-700 border-violet-200" },
  TELEGRAM: { label: "Telegram", className: "bg-sky-50 text-sky-700 border-sky-200" },
  SRI_FACTURADOR: { label: "SRI", className: "bg-amber-50 text-amber-700 border-amber-200" },
  OTHER: { label: "Otro", className: "bg-gray-50 text-gray-700 border-gray-200" },
};

const DOC_TYPES: Record<string, string> = {
  INVOICE: "Factura",
  CREDIT_NOTE: "Nota de crédito",
  DEBIT_NOTE: "Nota de débito",
};

const PREVIEW_STATUS: Record<string, { label: string; className: string; icon: typeof CheckCircle2 }> = {
  VALID: { label: "Válida", className: "text-emerald-700", icon: CheckCircle2 },
  WARNING: { label: "Advertencia", className: "text-amber-700", icon: AlertTriangle },
  ERROR: { label: "Error", className: "text-red-700", icon: XCircle },
  DUPLICATE: { label: "Duplicada", className: "text-slate-500", icon: Clock },
};

const MODE_LABELS: Record<ImportMode, string> = {
  HISTORICAL: "Histórica",
  MIGRATION: "Migración",
  NEW_SALE: "Venta nueva",
};

const BATCH_STATUS_BADGES: Record<string, { label: string; className: string }> = {
  COMPLETED: { label: "Completado", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  PARTIAL: { label: "Parcial", className: "bg-amber-50 text-amber-700 border-amber-200" },
  FAILED: { label: "Fallido", className: "bg-red-50 text-red-700 border-red-200" },
  PROCESSING: { label: "Procesando", className: "bg-blue-50 text-blue-700 border-blue-200" },
  UPLOADED: { label: "Subido", className: "bg-slate-50 text-slate-700 border-slate-200" },
  VALIDATED: { label: "Validado", className: "bg-slate-50 text-slate-700 border-slate-200" },
};

function isXmlFile(name: string): boolean {
  return name.toLowerCase().endsWith(".xml");
}

// ── Component ────────────────────────────────────────────────────────────────

export function SalesImportClient({ activeTab = "consolidated" }: { activeTab?: Tab }) {

  return (
    <div className="space-y-5">
      {activeTab !== "automatic" && <header>
        <h1 className="text-3xl font-black tracking-tight text-slate-950">Consolidar ventas</h1>
        <p className="mt-1 text-sm text-slate-600">
          Reúne en un solo lugar tus ventas de Facturom, archivos externos y otras integraciones.
        </p>
      </header>}

      <nav aria-label="Importación de ventas" className="flex gap-1 border-b overflow-x-auto">
        {([ ["consolidated", "Consolidado", "/facturacion/sales/imports"], ["import", "Importar archivo", "/facturacion/sales/imports/file"], ["automatic", "Importación automática", "/facturacion/sales/imports/automatic"] ] as const).map(([key, label, href]) => (
          <Link key={key} href={href} aria-current={activeTab === key ? "page" : undefined} className={`whitespace-nowrap px-4 py-2 text-sm font-medium ${activeTab === key ? "border-b-2 border-[#1E52F1] text-[#1E52F1]" : "text-slate-500 hover:text-slate-700"}`}>{label}</Link>
        ))}
      </nav>

      {activeTab === "consolidated" && <ConsolidatedTab />}
      {activeTab === "import" && <ImportTab />}
      {activeTab === "automatic" && <AutomaticTab />}
    </div>
  );
}

// ── Consolidated Tab ─────────────────────────────────────────────────────────

function ConsolidatedTab() {
  const [items, setItems] = useState<ConsolidatedItem[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const fetchData = useCallback(async (p: number, q: string, src: string, f: string, t: string, pp: number) => {
    try {
      const params = new URLSearchParams();
      params.set("page", String(p));
      params.set("perPage", String(pp));
      if (q) params.set("q", q);
      if (src) params.set("source", src);
      if (f) params.set("from", f);
      if (t) params.set("to", t);

      const res = await fetch(`/api/sales-import/consolidated?${params}`);
      const data = await res.json();
      if (data.ok) {
        setItems(data.items);
        setTotals(data.totals);
        setTotalPages(data.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(page, search, source, from, to, perPage);
  }, [page, source, from, to, perPage, fetchData]); // eslint-disable-line react-hooks/exhaustive-deps

  function onSearch(q: string) {
    setSearch(q);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setPage(1);
      fetchData(1, q, source, from, to, perPage);
    }, 300);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm"><a download href="/api/sales-import/consolidated?format=xlsx" className="underline">Exportar históricos importables XLSX</a><a download href="/api/sales-import/consolidated?format=csv" className="underline">Exportar históricos importables CSV</a></div>
      {/* Stats */}
      {totals && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MiniCard label="Ventas consolidadas" value={String(totals.totalSales)} />
          <MiniCard label="Total período" value={money(totals.totalAmount)} />
          <MiniCard label="Facturom" value={String(totals.facturomCount)} />
          <MiniCard label="Externas" value={String(totals.externalCount)} />
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400" />
          <Input
            placeholder="Buscar por serie, cliente, identificación..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            className="h-9"
          />
        </div>
        <select
          className="h-9 rounded-md border bg-white px-3 text-sm"
          value={source}
          onChange={(e) => { setSource(e.target.value); setPage(1); }}
        >
          <option value="">Todas las fuentes</option>
          <option value="FACTUROM">Facturom</option>
          <option value="MANUAL_IMPORT">Archivo</option>
          <option value="API">API</option>
          <option value="TELEGRAM">Telegram</option>
          <option value="SRI_FACTURADOR">SRI</option>
        </select>
        <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="h-9 w-36" />
        <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="h-9 w-36" />
        <select
          className="h-9 rounded-md border bg-white px-3 text-sm"
          value={perPage}
          onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
        >
          <option value="10">10</option>
          <option value="20">20</option>
          <option value="50">50</option>
          <option value="100">100</option>
        </select>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Comprobante</th>
                  <th className="px-3 py-2">Número</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Identificación</th>
                  <th className="px-3 py-2 text-right">Subtotal</th>
                  <th className="px-3 py-2 text-right">IVA</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Fuente</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={10} className="px-4 py-12 text-center text-slate-400">Cargando...</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={10} className="px-4 py-12 text-center text-slate-400">Sin resultados.</td></tr>
                ) : (
                  items.map((item) => {
                    const badge = SOURCE_BADGES[item.source] ?? SOURCE_BADGES.OTHER;
                    return (
                      <tr key={item.id} className="border-b last:border-0 hover:bg-slate-50/50">
                        <td className="px-3 py-2 whitespace-nowrap">
                          {item.issueDate ? new Date(item.issueDate).toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"}
                        </td>
                        <td className="px-3 py-2">{DOC_TYPES[item.documentType] ?? item.documentType}</td>
                        <td className="px-3 py-2 font-mono text-xs">{item.documentNumber ?? "—"}</td>
                        <td className="px-3 py-2">{(item.customerName ?? "Consumidor Final").substring(0, 30)}</td>
                        <td className="px-3 py-2 font-mono text-xs">{item.customerIdentification ?? "—"}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(item.subtotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(item.taxTotal)}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium">{money(item.total)}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${badge.className}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs">{item.status}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-500">Página {page} de {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Siguiente</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Import Tab ───────────────────────────────────────────────────────────────

function ImportTab() {
  const [step, setStep] = useState<ImportStep>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const fileRef = useRef<HTMLInputElement>(null);

  const [importMode, setImportMode] = useState<ImportMode>("HISTORICAL");
  const [migrationEffects, setMigrationEffects] = useState<MigrationEffects>({
    inventory: false,
    receivables: false,
    collections: false,
    accounting: false,
  });
  const [warehouseId, setWarehouseId] = useState("");
  const [createMissingCustomers, setCreateMissingCustomers] = useState(false);

  function buildFormData(): FormData {
    const form = new FormData();
    if (isXmlFile(file!.name)) {
      form.append("files", file!);
    } else {
      form.append("file", file!);
    }
    form.append("importMode", importMode);
    if (createMissingCustomers) form.append("createMissingCustomers", "true");
    if (importMode === "MIGRATION" || importMode === "NEW_SALE") {
      if (warehouseId) form.append("warehouseId", warehouseId);
    }
    if (importMode === "MIGRATION") {
      if (migrationEffects.inventory) form.append("effectInventory", "true");
      if (migrationEffects.receivables) form.append("effectReceivables", "true");
      if (migrationEffects.collections) form.append("effectCollections", "true");
      if (migrationEffects.accounting) form.append("effectAccounting", "true");
    }
    return form;
  }

  async function handleUpload() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      if (isXmlFile(file.name)) {
        setStep("mode");
      } else {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/sales-import/preview", { method: "POST", body: form });
        const data = await res.json();
        if (data.ok) {
          setPreview(data.preview);
          setStep("mode");
        } else {
          setError(data.error ?? "Error al procesar el archivo.");
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleProceedToPreview() {
    if (!file) return;
    if (isXmlFile(file.name)) {
      await handleConfirm();
      return;
    }
    if (preview) {
      setStep("preview");
    }
  }

  async function handleConfirm() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const form = buildFormData();
      const endpoint = isXmlFile(file.name) ? "/api/sales-import/xml" : "/api/sales-import/confirm";
      const res = await fetch(endpoint, { method: "POST", body: form });
      const data = await res.json();
      if (data.ok) {
        setResult({
          imported: data.imported,
          skipped: data.skipped,
          errors: data.errors ?? [],
          totalAmount: data.totalAmount,
          batchId: data.batchId,
        });
        setStep("result");
      } else {
        setError(data.error ?? "Error al importar.");
      }
    } finally {
      setLoading(false);
    }
  }

  function resetImport() {
    setStep("upload");
    setFile(null);
    setPreview(null);
    setResult(null);
    setError("");
    setExpanded(new Set());
    setImportMode("HISTORICAL");
    setMigrationEffects({ inventory: false, receivables: false, collections: false, accounting: false });
    setWarehouseId("");
    setCreateMissingCustomers(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  function toggleExpand(serie: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(serie)) next.delete(serie); else next.add(serie);
      return next;
    });
  }

  function toggleEffect(key: keyof MigrationEffects) {
    setMigrationEffects((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const activeEffectLabels: string[] = [];
  if (migrationEffects.inventory) activeEffectLabels.push("inventario");
  if (migrationEffects.receivables) activeEffectLabels.push("cuentas por cobrar");
  if (migrationEffects.collections) activeEffectLabels.push("cobros");
  if (migrationEffects.accounting) activeEffectLabels.push("contabilidad");

  return (
    <>
      {error && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* ── Step: Upload ──────────────────────────────────────────────── */}

      {step === "upload" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Upload className="h-5 w-5" /> Subir archivo
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button variant="outline" size="sm" asChild>
              <a href="/api/sales-import/template" download>
                <Download className="mr-1 h-4 w-4" /> Descargar plantilla XLSX
              </a>
            </Button>

            <div className="rounded-lg border-2 border-dashed border-slate-200 p-8 text-center">
              <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-2 text-sm text-slate-500">Soporta CSV, XLSX y XML de comprobantes electrónicos</p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.xlsx,.xml"
                className="mt-3"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(""); }}
              />
            </div>

            <Button onClick={handleUpload} disabled={!file || loading} className="bg-[#1E52F1] hover:bg-[#1E52F1]/90">
              {loading ? "Procesando..." : "Continuar"}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── Step: Mode Selection ──────────────────────────────────────── */}

      {step === "mode" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-5 w-5" /> Modalidad de importación
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* HISTORICAL */}
            <label className={`flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors ${importMode === "HISTORICAL" ? "border-[#1E52F1] bg-blue-50/40" : "border-slate-200 hover:border-slate-300"}`}>
              <input
                type="radio"
                name="importMode"
                value="HISTORICAL"
                checked={importMode === "HISTORICAL"}
                onChange={() => setImportMode("HISTORICAL")}
                className="mt-0.5 accent-[#1E52F1]"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">Registro histórico <span className="ml-1 text-xs font-normal text-slate-500">(predeterminada)</span></p>
                <p className="mt-0.5 text-xs text-slate-600">Los documentos se importan para consulta y reportes. No se modifica inventario, cartera ni contabilidad.</p>
              </div>
            </label>

            {/* MIGRATION */}
            <label className={`flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors ${importMode === "MIGRATION" ? "border-[#1E52F1] bg-blue-50/40" : "border-slate-200 hover:border-slate-300"}`}>
              <input
                type="radio"
                name="importMode"
                value="MIGRATION"
                checked={importMode === "MIGRATION"}
                onChange={() => setImportMode("MIGRATION")}
                className="mt-0.5 accent-[#1E52F1]"
              />
              <div className="flex-1">
                <p className="text-sm font-semibold text-slate-900">Migración con efectos operativos</p>
                <p className="mt-0.5 text-xs text-slate-600">Permite aplicar efectos autorizados explícitamente sobre inventario, cartera y contabilidad.</p>
              </div>
            </label>

            {importMode === "MIGRATION" && (
              <div className="ml-8 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-700">Seleccione los efectos a aplicar:</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={migrationEffects.inventory} onChange={() => toggleEffect("inventory")} className="accent-[#1E52F1]" />
                    Descontar inventario
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={migrationEffects.receivables} onChange={() => toggleEffect("receivables")} className="accent-[#1E52F1]" />
                    Registrar cuentas por cobrar
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={migrationEffects.collections} onChange={() => toggleEffect("collections")} className="accent-[#1E52F1]" />
                    Registrar cobros históricos
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={migrationEffects.accounting} onChange={() => toggleEffect("accounting")} className="accent-[#1E52F1]" />
                    Contabilizar
                  </label>
                </div>

                {migrationEffects.inventory && (
                  <div className="space-y-1">
                    <Label className="text-xs text-slate-600">Bodega</Label>
                    <Input
                      value={warehouseId}
                      onChange={(e) => setWarehouseId(e.target.value)}
                      placeholder="ID de bodega (opcional — usa la predeterminada)"
                      className="h-9"
                    />
                  </div>
                )}
              </div>
            )}

            {/* NEW_SALE */}
            <label className={`flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors ${importMode === "NEW_SALE" ? "border-[#1E52F1] bg-blue-50/40" : "border-slate-200 hover:border-slate-300"}`}>
              <input
                type="radio"
                name="importMode"
                value="NEW_SALE"
                checked={importMode === "NEW_SALE"}
                onChange={() => setImportMode("NEW_SALE")}
                className="mt-0.5 accent-[#1E52F1]"
              />
              <div>
                <p className="text-sm font-semibold text-slate-900">Ventas nuevas</p>
                <p className="mt-0.5 text-xs text-slate-600">Cada documento crea una venta real con efectos completos: inventario, tesorería y contabilidad. Todos los productos deben existir en el catálogo. No se emiten comprobantes electrónicos.</p>
              </div>
            </label>

            {importMode === "NEW_SALE" && (
              <div className="ml-8 space-y-3 rounded-lg border border-violet-200 bg-violet-50/50 p-4">
                <div>
                  <Label htmlFor="warehouse-new-sale" className="text-xs font-medium text-slate-700">Bodega (opcional)</Label>
                  <Input
                    id="warehouse-new-sale"
                    placeholder="ID de bodega"
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="mt-1 h-8 text-xs"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Si no se indica, se usará la bodega predeterminada.</p>
                </div>
              </div>
            )}

            {/* Create missing customers */}
            <div className="border-t pt-4">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={createMissingCustomers} onChange={() => setCreateMissingCustomers(!createMissingCustomers)} className="accent-[#1E52F1]" />
                Crear clientes faltantes automáticamente
              </label>
              <p className="ml-6 text-xs text-slate-500">Si un cliente del archivo no existe en Facturom, se creará con los datos proporcionados.</p>
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={() => { setStep("upload"); setError(""); }}>Volver</Button>
              <Button
                onClick={handleProceedToPreview}
                disabled={loading}
                className="bg-[#1E52F1] hover:bg-[#1E52F1]/90"
              >
                {loading ? "Procesando..." : isXmlFile(file?.name ?? "") ? "Importar XML" : "Continuar con vista previa"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Step: Preview ─────────────────────────────────────────────── */}

      {step === "preview" && preview && (
        <div className="space-y-4">
          {/* Mode banner */}
          <ModeBanner importMode={importMode} activeEffectLabels={activeEffectLabels} />

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <MiniCard label="Documentos" value={String(preview.totalDocuments)} />
            <MiniCard label="Válidos" value={String(preview.validDocuments)} tone="success" />
            <MiniCard label="Advertencias" value={String(preview.warningDocuments)} tone={preview.warningDocuments > 0 ? "error" : undefined} />
            <MiniCard label="Errores" value={String(preview.errorDocuments)} tone={preview.errorDocuments > 0 ? "error" : undefined} />
            <MiniCard label="Duplicados" value={String(preview.duplicateDocuments)} />
          </div>

          <p className="text-sm text-slate-600">Total acumulado: <span className="font-semibold">{money(preview.totalAmount)}</span></p>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                      <th className="px-3 py-2 w-8"></th>
                      <th className="px-3 py-2">Serie</th>
                      <th className="px-3 py-2">Fecha</th>
                      <th className="px-3 py-2">Cliente</th>
                      <th className="px-3 py-2">Líneas</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                      <th className="px-3 py-2 text-right">IVA</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.documents.map((doc) => {
                      const st = PREVIEW_STATUS[doc.status];
                      const Icon = st?.icon ?? CheckCircle2;
                      const isExpanded = expanded.has(doc.serie);
                      return (
                        <PreviewRow
                          key={doc.serie}
                          doc={doc}
                          st={st}
                          Icon={Icon}
                          isExpanded={isExpanded}
                          onToggle={() => toggleExpand(doc.serie)}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setStep("mode")}>Volver</Button>
            <Button
              onClick={handleConfirm}
              disabled={preview.errorDocuments > 0 && preview.validDocuments === 0 && preview.warningDocuments === 0 || loading}
              className="bg-[#1E52F1] hover:bg-[#1E52F1]/90"
            >
              {loading ? "Importando..." : `Confirmar importación (${preview.validDocuments + preview.warningDocuments} documentos)`}
            </Button>
          </div>
        </div>
      )}

      {/* ── Step: Result ──────────────────────────────────────────────── */}

      {step === "result" && result && (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <div>
                <p className="text-lg font-semibold text-slate-900">Importación completada</p>
                <p className="text-sm text-slate-600">
                  {result.imported} documentos importados · {result.skipped} omitidos (duplicados) · Total: {money(result.totalAmount)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Modalidad: {MODE_LABELS[importMode]}</p>
              </div>
            </div>

            {result.errors.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-sm font-medium text-red-800">Errores ({result.errors.length}):</p>
                <ul className="mt-1 list-inside list-disc text-xs text-red-700">
                  {result.errors.map((err, i) => <li key={i}>{err}</li>)}
                </ul>
              </div>
            )}

            <div className="flex gap-3 flex-wrap">
              <Button onClick={resetImport} variant="outline">Importar otro archivo</Button>
              {result.batchId && result.errors.length > 0 && (
                <Button variant="outline" size="sm" asChild>
                  <a href={`/api/sales-import/batches/${result.batchId}/report`} download>
                    <Download className="mr-1 h-4 w-4" /> Descargar reporte de errores
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Import History ────────────────────────────────────────────── */}

      <ImportHistorySection />
    </>
  );
}

// ── Preview Row (extracted for key correctness) ─────────────────────────────

function PreviewRow({ doc, st, Icon, isExpanded, onToggle }: {
  doc: DocumentPreview;
  st: { label: string; className: string; icon: typeof CheckCircle2 } | undefined;
  Icon: typeof CheckCircle2;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr className="border-b last:border-0 hover:bg-slate-50/50 cursor-pointer" onClick={onToggle}>
        <td className="px-3 py-2">
          <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
        </td>
        <td className="px-3 py-2 font-mono text-xs font-medium">{doc.serie}</td>
        <td className="px-3 py-2 whitespace-nowrap">{doc.issueDate ? new Date(doc.issueDate).toLocaleDateString("es-EC") : "—"}</td>
        <td className="px-3 py-2">{doc.customerName}</td>
        <td className="px-3 py-2 text-center">{doc.itemCount}</td>
        <td className="px-3 py-2 text-right tabular-nums">{money(doc.subtotal)}</td>
        <td className="px-3 py-2 text-right tabular-nums">{money(doc.tax)}</td>
        <td className="px-3 py-2 text-right tabular-nums font-medium">{money(doc.total)}</td>
        <td className="px-3 py-2">
          <span className={`inline-flex items-center gap-1 text-xs font-medium ${st?.className ?? ""}`}>
            <Icon className="h-3.5 w-3.5" /> {st?.label ?? doc.status}
          </span>
        </td>
      </tr>
      {isExpanded && (
        <tr>
          <td colSpan={9} className="bg-slate-50 px-6 py-2">
            <ul className="list-disc list-inside text-xs text-slate-600 space-y-0.5">
              {doc.messages.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}

// ── Mode Banner ─────────────────────────────────────────────────────────────

function ModeBanner({ importMode, activeEffectLabels }: { importMode: ImportMode; activeEffectLabels: string[] }) {
  if (importMode === "HISTORICAL") {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>Importación histórica — sin efectos operativos. Los documentos se importan solo para consulta y reportes.</p>
      </div>
    );
  }
  if (importMode === "MIGRATION") {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Migración con efectos operativos</p>
          {activeEffectLabels.length > 0 ? (
            <p className="mt-0.5">Se aplicarán: {activeEffectLabels.join(", ")}.</p>
          ) : (
            <p className="mt-0.5">No se seleccionaron efectos — equivale a un registro histórico.</p>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">Ventas nuevas — efectos completos</p>
        <p className="mt-0.5">Cada documento creará una venta real con descuento de inventario, cobro registrado y asiento contable. Todos los productos deben existir en el catálogo. No se emiten comprobantes electrónicos.</p>
      </div>
    </div>
  );
}

// ── Import History Section ──────────────────────────────────────────────────

function ImportHistorySection() {
  const [batches, setBatches] = useState<BatchEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const loaded = useRef(false);

  async function fetchBatches() {
    if (loaded.current) return;
    setLoading(true);
    try {
      const res = await fetch("/api/sales-import/batches");
      const data = await res.json();
      if (data.ok) setBatches(data.batches);
    } finally {
      setLoading(false);
      loaded.current = true;
    }
  }

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) fetchBatches();
  }

  async function handleDelete(batchId: string) {
    if (!confirm("¿Eliminar este lote de importación? Las ventas importadas asociadas serán eliminadas.")) return;
    const res = await fetch(`/api/sales-import/batches/${batchId}`, { method: "DELETE" });
    const data = await res.json();
    if (data.ok) {
      setBatches((prev) => prev.filter((b) => b.id !== batchId));
    }
  }

  return (
    <details open={open} className="rounded-xl border border-slate-200 px-4 py-3 mt-6">
      <summary className="cursor-pointer text-sm font-medium text-slate-600 flex items-center gap-2" onClick={(e) => { e.preventDefault(); handleToggle(); }}>
        <History className="h-4 w-4" />
        Historial de importaciones
      </summary>
      {open && (
        <div className="pt-3">
          {loading ? (
            <p className="text-sm text-slate-400 py-4 text-center">Cargando...</p>
          ) : batches.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">Sin importaciones registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-2">Archivo</th>
                    <th className="px-3 py-2">Modalidad</th>
                    <th className="px-3 py-2">Estado</th>
                    <th className="px-3 py-2 text-right">Importados</th>
                    <th className="px-3 py-2 text-right">Omitidos</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">Usuario</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => {
                    const sb = BATCH_STATUS_BADGES[b.status] ?? BATCH_STATUS_BADGES.UPLOADED;
                    return (
                      <tr key={b.id} className="border-b last:border-0">
                        <td className="px-3 py-2 text-xs">{b.fileName}</td>
                        <td className="px-3 py-2 text-xs">{MODE_LABELS[(b.importMode ?? "HISTORICAL") as ImportMode] ?? b.importMode}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${sb.className}`}>{sb.label}</span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">{b.importedSales}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{b.skippedSales ?? 0}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(Number(b.totalAmount))}</td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap">{new Date(b.createdAt).toLocaleDateString("es-EC")}</td>
                        <td className="px-3 py-2 text-xs">{b.createdByName}</td>
                        <td className="px-3 py-2">
                          {b.status === "FAILED" && (
                            <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700 h-7 w-7 p-0" onClick={() => handleDelete(b.id)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

// ── Automatic Tab ────────────────────────────────────────────────────────────

type SyncConfig = {
  enabled: boolean;
  sriEnabled: boolean;
  apiEnabled: boolean;
  syncFrequency: string;
  lastSyncAt: string | null;
  lastSuccessAt: string | null;
  nextSyncAt: string | null;
  lastError: string | null;
};

function AutomaticTab() {
  const progress = useSyncJobs("/api/sales-import/sync-jobs?page=1&pageSize=20");
  const [credential, setCredential] = useState<SalesCredentialView | null>(null);
  const [config, setConfig] = useState<SyncConfig | null>(null);
  const [hasFeature, setHasFeature] = useState<boolean | null>(null);
  const [tokens, setTokens] = useState<Token[]>([]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const actionPending = useRef(false);
  const syncJobs = progress.jobs.filter((job) => job.type === "SYNC_ISSUED_DOCUMENTS");
  const syncJob = syncJobs.find((job) => ["RUNNING", "QUEUED"].includes(job.status)) ?? progress.resumeJob ?? selectVisibleSyncJob(syncJobs);

  const fetchData = useCallback((background = false, signal?: AbortSignal) => {
    return Promise.all([
      fetch("/api/sales-import/auto-sync", { cache: "no-store", signal }),
      fetch("/api/sales-import/tokens", { cache: "no-store", signal }),
    ]).then(async ([syncRes, tokenRes]) => {
      if (!syncRes.ok || !tokenRes.ok) throw new Error("No se pudo cargar la configuración.");
      return Promise.all([syncRes.json(), tokenRes.json()]);
    }).then(([syncData, tokenData]) => {
      if (signal?.aborted) return;
      if (syncData.ok) { setConfig(syncData.config); setHasFeature(syncData.hasFeature); setCredential(syncData.credential); setLoadError(null); }
      if (tokenData.ok) setTokens(tokenData.tokens);
    }).catch(() => {
      if (!signal?.aborted) setLoadError("No se pudo cargar la configuración de sincronización.");
    }).finally(() => { if (!signal?.aborted && !background) setLoading(false); });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchData(false, controller.signal);
    return () => controller.abort();
  }, [fetchData]);
  useEffect(() => {
    const controller = new AbortController();
    if (progress.job?.status) void fetchData(true, controller.signal);
    return () => controller.abort();
  }, [fetchData, progress.job?.status, progress.job?.id]);

  async function updateConfig(patch: Record<string, unknown>) {
    if (actionPending.current) return;
    actionPending.current = true; setSyncing(true); setError("");
    try {
      const res = await fetch("/api/sales-import/auto-sync", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo guardar la programación.");
      setConfig(data.config);
    } catch (err) { setError(err instanceof Error ? err.message : "Error de conexión."); }
    finally { actionPending.current = false; setSyncing(false); }
  }

  async function manualSync() {
    if (actionPending.current) return;
    actionPending.current = true; setSyncing(true); setError("");
    try {
      const res = await fetch("/api/sales-import/auto-sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(syncJob?.resumable ? { action: "resume_sync" } : { action: "manual_sync" }) });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo iniciar la sincronización.");
      if (data.job) progress.trackJob(data.job);
      await progress.refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Error de conexión."); }
    finally { actionPending.current = false; setSyncing(false); }
  }

  async function generateToken() {
    setError("");
    try {
      const res = await fetch("/api/sales-import/tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "API", label: newLabel || undefined }),
      });
      const data = await res.json();
      if (data.ok) { setNewToken(data.plaintext); setNewLabel(""); fetchData(); }
    } catch { setError("Error al generar token."); }
  }

  async function revokeToken(id: string) {
    if (!confirm("¿Revocar este token? Las integraciones que lo usen dejarán de funcionar.")) return;
    await fetch("/api/sales-import/tokens", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokenId: id }),
    });
    fetchData();
  }

  function copyToken() {
    if (newToken) {
      navigator.clipboard.writeText(newToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  if (hasFeature === false) {
    return (
      <div className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              Importación automática
              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700">Premium</span>
            </h2>
          </div>
        </div>
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <Shield className="mx-auto h-12 w-12 text-slate-300" />
            <div>
              <p className="text-lg font-semibold text-slate-900">Disponible en el plan Empresarial</p>
              <p className="mt-1 text-sm text-slate-600">La importación automática desde el SRI y por API está disponible en el plan Empresarial.</p>
            </div>
            <Button asChild className="bg-[#1E52F1] hover:bg-[#1E52F1]/90">
              <a href="/facturacion/settings/billing">Ver planes</a>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <SalesAutomaticSyncView
        credential={credential} config={config} job={syncJob} latestJob={progress.job}
        busy={syncing} loading={loading} error={error || loadError || progress.error}
        onSync={manualSync} onToggle={(enabled) => updateConfig({ enabled, sriEnabled: true })}
        onFrequency={(syncFrequency) => updateConfig({ syncFrequency })}
      />

      <details className="rounded-xl border border-slate-200 px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-slate-600">Otras integraciones · API</summary>
        <div className="pt-4">
      {/* API Integration Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Key className="h-5 w-5 text-violet-600" /> Integración por API
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">Conecta sistemas externos con Facturom mediante una API segura.</p>

          {!showApiConfig ? (
            <Button variant="outline" onClick={() => setShowApiConfig(true)}>
              <Key className="mr-1 h-4 w-4" /> Configurar API
            </Button>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-500 block mb-1">Etiqueta (opcional)</label>
                  <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} className="h-9 w-48" placeholder="Mi integración" />
                </div>
                <Button onClick={generateToken} className="bg-[#1E52F1] hover:bg-[#1E52F1]/90">
                  <Key className="mr-1 h-4 w-4" /> Generar token
                </Button>
              </div>

              {newToken && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-2">
                  <p className="text-sm font-medium text-emerald-800">Token generado — cópialo ahora, no se mostrará de nuevo.</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 overflow-hidden text-ellipsis whitespace-nowrap rounded bg-white px-3 py-1.5 font-mono text-xs border">{newToken}</code>
                    <Button variant="outline" size="sm" onClick={copyToken}>
                      <Copy className="mr-1 h-3.5 w-3.5" /> {copied ? "Copiado" : "Copiar"}
                    </Button>
                  </div>
                </div>
              )}

              {tokens.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-2">Prefijo</th>
                        <th className="px-3 py-2">Fuente</th>
                        <th className="px-3 py-2">Etiqueta</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2">Último uso</th>
                        <th className="px-3 py-2">Creado</th>
                        <th className="px-3 py-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {tokens.map((t) => (
                        <tr key={t.id} className="border-b last:border-0">
                          <td className="px-3 py-2 font-mono text-xs">{t.tokenPrefix}...</td>
                          <td className="px-3 py-2">{t.source === "TELEGRAM" ? "Telegram" : "API"}</td>
                          <td className="px-3 py-2">{t.label ?? "—"}</td>
                          <td className="px-3 py-2">
                            <span className={`text-xs font-medium ${t.enabled ? "text-emerald-700" : "text-red-600"}`}>
                              {t.enabled ? "Activo" : "Revocado"}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-xs">{t.lastUsedAt ? new Date(t.lastUsedAt).toLocaleDateString("es-EC") : "Nunca"}</td>
                          <td className="px-3 py-2 text-xs">{new Date(t.createdAt).toLocaleDateString("es-EC")}</td>
                          <td className="px-3 py-2">
                            {t.enabled && (
                              <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => revokeToken(t.id)}>
                                <Trash2 className="mr-1 h-3.5 w-3.5" /> Revocar
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="rounded-lg border bg-slate-50 p-4 space-y-2">
                <p className="text-sm font-medium">Ejemplo de uso</p>
                <pre className="rounded bg-white border p-3 text-xs overflow-x-auto">{`POST /api/sales-import/ingest
Authorization: Bearer fsi_...

{
  "documentNumber": "001-100-000011434",
  "issueDate": "2026-10-30",
  "subtotal": 17.25,
  "tax": 2.59,
  "total": 19.84,
  "customer": {
    "identification": "1712345678",
    "name": "Cliente ejemplo"
  }
}`}</pre>
              </div>
            </>
          )}
        </CardContent>
      </Card>
        </div>
      </details>
    </div>
  );
}

// ── Small helpers ────────────────────────────────────────────────────────────

function MiniCard({ label, value, tone }: { label: string; value: string; tone?: "success" | "error" }) {
  const color = tone === "success" ? "text-emerald-700" : tone === "error" ? "text-red-700" : "text-slate-900";
  return (
    <Card>
      <CardContent className="px-4 py-3">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className={`text-xl font-bold ${color}`}>{value}</p>
      </CardContent>
    </Card>
  );
}
