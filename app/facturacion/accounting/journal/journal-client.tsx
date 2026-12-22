"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState, useRef, useCallback } from "react";
import {
  Search, Plus, Download, Printer, Pencil, Copy,
  X, ChevronLeft, ChevronRight, FileText, Eye,
  MoreHorizontal, History,
} from "lucide-react";

type JournalLine = {
  id: string;
  debit: string;
  credit: string;
  description: string | null;
  account: { id: string; code: string; name: string };
  costCenter?: { id: string; code: string; name: string; type: string } | null;
  project?: { id: string; code: string; name: string; type: string } | null;
};

type JournalEntry = {
  id: string;
  number: string;
  updatedAt: string;
  createdAt: string;
  date: string;
  description: string;
  status: string;
  sourceType: string;
  sourceId: string | null;
  totalDebit: string;
  totalCredit: string;
  lines: JournalLine[];
};

type AccountOption = { id: string; code: string; name: string };
type CostCenterOption = { id: string; code: string; name: string; type: string };

type DraftLine = {
  id?: string;
  accountId: string;
  description: string;
  debit: string;
  credit: string;
  costCenterId: string;
  projectId: string;
};

type AuditEntry = {
  id: string;
  action: string;
  createdAt: string;
  metadata: Record<string, string> | null;
  user: { id: string; name: string | null; email: string | null } | null;
};

type TraceItem = {
  module: string;
  reference: string;
  origin: string;
  relation: string;
  pdfUrl: string | null;
};

const emptyLine = (): DraftLine => ({
  accountId: "", description: "", debit: "", credit: "", costCenterId: "", projectId: "",
});

type Props = {
  accounts: AccountOption[];
  costCenters: CostCenterOption[];
  canWrite: boolean;
  initialEntries: JournalEntry[];
  initialTotal: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
};

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Borrador", className: "bg-yellow-100 text-yellow-800" },
  POSTED: { label: "Contabilizado", className: "bg-green-100 text-green-800" },
  REVERSED: { label: "Reversado", className: "bg-red-100 text-red-800" },
};

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: "Contabilidad",
  OPENING: "Apertura",
  SALE: "Ventas",
  PURCHASE: "Compras",
  TREASURY: "Tesorería",
  CLOSING: "Cierre",
  REVERSAL: "Reversión",
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "accounting.journal_draft_updated": "Borrador actualizado",
  "accounting.journal_reversed": "Asiento reversado",
  "accounting.journal_posted": "Asiento contabilizado",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-EC", {
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-EC", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function formatAmount(val: string) {
  return Number(val).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function sequentialFromNumber(num: string) {
  const parts = num.split("-");
  const seq = parts[parts.length - 1];
  return seq ? parseInt(seq, 10).toString() : num;
}

function wasModified(entry: JournalEntry) {
  return entry.updatedAt !== entry.createdAt;
}

export function JournalClient({
  initialEntries, initialTotal, totalPages: initTotalPages,
  currentPage: initPage, pageSize: initPageSize,
  accounts, costCenters, canWrite,
}: Props) {
  const [entries, setEntries] = useState(initialEntries);
  const [total, setTotal] = useState(initialTotal);
  const [page, setPage] = useState(initPage);
  const [pageSz, setPageSz] = useState(initPageSize);
  const [totalPg, setTotalPg] = useState(initTotalPages);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [searchText, setSearchText] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [traceEntry, setTraceEntry] = useState<JournalEntry | null>(null);
  const [traceItems, setTraceItems] = useState<TraceItem[]>([]);
  const [traceLoading, setTraceLoading] = useState(false);
  const [historyEntry, setHistoryEntry] = useState<JournalEntry | null>(null);
  const [historyLogs, setHistoryLogs] = useState<AuditEntry[]>([]);
  const [actionMenuId, setActionMenuId] = useState<string | null>(null);

  const [date, setDate] = useState(() => todayStr());
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const lock = useRef(false);

  const [accountSearch, setAccountSearch] = useState<Record<number, string>>({});

  const projects = costCenters.filter(c => c.type === "PROJECT");
  const centers = costCenters.filter(c => c.type === "COST_CENTER");

  function todayStr() {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guayaquil",
      year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date());
  }

  const cents = (value: string) => Math.round((Number(value) || 0) * 100);
  const debitTotal = lines.reduce((sum, l) => sum + cents(l.debit), 0);
  const creditTotal = lines.reduce((sum, l) => sum + cents(l.credit), 0);

  const valid = description.trim().length > 0 &&
    date.length > 0 &&
    debitTotal > 0 && debitTotal === creditTotal &&
    lines.every(l =>
      l.accountId &&
      /^\d{0,10}(\.\d{1,2})?$/.test(l.debit) &&
      /^\d{0,10}(\.\d{1,2})?$/.test(l.credit) &&
      ((cents(l.debit) > 0 && cents(l.credit) === 0) ||
       (cents(l.credit) > 0 && cents(l.debit) === 0))
    );

  function updateLine(index: number, field: keyof DraftLine, value: string) {
    setLines(prev => prev.map((l, i) => i === index ? { ...l, [field]: value } : l));
  }

  async function fetchApi(url: string, body?: unknown, method = "POST") {
    const opts: RequestInit = {
      method,
      headers: { "Content-Type": "application/json" },
    };
    if (body !== undefined) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    if (method === "GET" && res.headers.get("content-type")?.includes("spreadsheet")) {
      return res;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || data.error || "Error en la operación.");
    return data;
  }

  const fetchEntries = useCallback(async (pg: number, ps: number) => {
    const params = new URLSearchParams();
    params.set("page", String(pg));
    params.set("pageSize", String(ps));
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (sourceFilter) params.set("sourceType", sourceFilter);
    if (searchText.trim()) params.set("search", searchText.trim());

    const data = await fetchApi(`/api/accounting/journal?${params}`, undefined, "GET");
    setEntries(data.entries);
    setTotal(data.total);
    setPage(data.page);
    setPageSz(data.pageSize);
    setTotalPg(data.totalPages);
  }, [dateFrom, dateTo, sourceFilter, searchText]);

  async function handleSearch() {
    setBusy(true);
    setError("");
    try {
      await fetchEntries(1, pageSz);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al buscar.");
    } finally {
      setBusy(false);
    }
  }

  async function goPage(pg: number) {
    setBusy(true);
    try {
      await fetchEntries(pg, pageSz);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al paginar.");
    } finally {
      setBusy(false);
    }
  }

  async function changePageSize(newSize: number) {
    setPageSz(newSize);
    setBusy(true);
    try {
      await fetchEntries(1, newSize);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cambiar tamaño.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadExcel() {
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (sourceFilter) params.set("sourceType", sourceFilter);
      if (searchText.trim()) params.set("search", searchText.trim());

      const res = await fetch(`/api/accounting/journal/export?${params}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Error al generar el archivo.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `libro-diario-${todayStr()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al descargar.");
    }
  }

  async function printPdf(entryId: string) {
    try {
      const res = await fetch(`/api/accounting/journal/${entryId}/pdf`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Error al generar PDF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al imprimir.");
    }
    setActionMenuId(null);
  }

  async function showTrace(entry: JournalEntry) {
    setTraceEntry(entry);
    setTraceItems([]);
    setTraceLoading(true);
    setActionMenuId(null);
    try {
      const items = await fetchApi(`/api/accounting/journal/${entry.id}/trace`, undefined, "GET");
      setTraceItems(items as TraceItem[]);
    } catch {
      setTraceItems([]);
    } finally {
      setTraceLoading(false);
    }
  }

  async function showHistory(entry: JournalEntry) {
    setHistoryEntry(entry);
    setHistoryLogs([]);
    setActionMenuId(null);
    try {
      const logs = await fetchApi(`/api/accounting/journal/${entry.id}/history`, undefined, "GET");
      setHistoryLogs(logs as AuditEntry[]);
    } catch {
      setHistoryLogs([]);
    }
  }

  async function save() {
    if (!valid || !canWrite || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        expectedUpdatedAt: editing?.updatedAt,
        date,
        description: description.trim(),
        lines: lines.map(l => ({
          ...(l.id ? { id: l.id } : {}),
          accountId: l.accountId,
          description: l.description,
          debit: (cents(l.debit) / 100).toFixed(2),
          credit: (cents(l.credit) / 100).toFixed(2),
          costCenterId: l.costCenterId || undefined,
          projectId: l.projectId || undefined,
        })),
      };

      if (editing) {
        await fetchApi(`/api/accounting/journal/${editing.id}`, payload, "PATCH");
      } else {
        await fetchApi("/api/accounting/journal", payload);
      }
      setShowForm(false);
      setEditing(null);
      setDescription("");
      setLines([emptyLine(), emptyLine()]);
      setSuccess(editing ? "Borrador actualizado." : "Asiento guardado como borrador.");
      await fetchEntries(page, pageSz);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function editEntry(entry: JournalEntry) {
    setEditing(entry);
    setDate(entry.date.slice(0, 10));
    setDescription(entry.description);
    setLines(entry.lines.map(l => ({
      id: l.id,
      accountId: l.account.id,
      description: l.description ?? "",
      debit: Number(l.debit).toFixed(2),
      credit: Number(l.credit).toFixed(2),
      costCenterId: l.costCenter?.id ?? "",
      projectId: l.project?.id ?? "",
    })));
    setError("");
    setSuccess("");
    setShowForm(true);
    setActionMenuId(null);
  }

  function duplicateEntry(entry: JournalEntry) {
    setEditing(null);
    setDate(todayStr());
    setDescription(entry.description);
    setLines(entry.lines.map(l => ({
      accountId: l.account.id,
      description: l.description ?? "",
      debit: Number(l.debit).toFixed(2),
      credit: Number(l.credit).toFixed(2),
      costCenterId: l.costCenter?.id ?? "",
      projectId: l.project?.id ?? "",
    })));
    setError("");
    setSuccess("");
    setShowForm(true);
    setActionMenuId(null);
  }

  async function postEntry(id: string) {
    if (!canWrite || lock.current) return;
    if (!window.confirm("¿Confirmas contabilizar este asiento?")) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await fetchApi(`/api/accounting/journal/${id}/post`, {});
      setSuccess("Asiento contabilizado correctamente.");
      await fetchEntries(page, pageSz);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al contabilizar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  function getFilteredAccounts(index: number) {
    const q = (accountSearch[index] ?? "").toLowerCase();
    if (!q) return accounts;
    return accounts.filter(a =>
      a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Desde</span>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Hasta</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="text-muted-foreground">Tipo / origen</span>
          <select
            className="rounded-md border bg-background px-3 py-2 text-sm h-10"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
          >
            <option value="">Todos</option>
            <option value="MANUAL">Contabilidad</option>
            <option value="OPENING">Apertura</option>
            <option value="SALE">Ventas</option>
            <option value="PURCHASE">Compras</option>
            <option value="TREASURY">Tesorería</option>
            <option value="CLOSING">Cierre</option>
            <option value="REVERSAL">Reversión</option>
          </select>
        </label>
        <Button variant="outline" disabled={busy} onClick={handleSearch}>
          <Search className="mr-1 h-4 w-4" /> Buscar
        </Button>
        <Button variant="outline" disabled={busy} onClick={downloadExcel}>
          <Download className="mr-1 h-4 w-4" /> Descargar Excel
        </Button>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar número o descripción..."
            className="pl-9"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
          />
        </div>
        {canWrite && (
          <Button
            className="bg-[#FF0099] text-white hover:bg-[#D90082]"
            disabled={busy}
            onClick={() => {
              setEditing(null);
              setDate(todayStr());
              setDescription("");
              setLines([emptyLine(), emptyLine()]);
              setShowForm(true);
              setError("");
              setSuccess("");
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Nuevo asiento
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {showForm && canWrite && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="text-lg font-semibold">
              {editing ? `Editar borrador ${editing.number}` : "Nuevo asiento contable"}
            </h2>
            <fieldset disabled={busy} className="space-y-4">
              <div className="grid gap-3 md:grid-cols-3">
                <label className="space-y-1 text-sm">
                  <span>Descripción</span>
                  <Input value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Descripción del asiento" />
                </label>
                <label className="space-y-1 text-sm">
                  <span>Fecha contable</span>
                  <Input type="date" value={date}
                    onChange={(e) => setDate(e.target.value)} />
                </label>
                <label className="space-y-1 text-sm">
                  <span>Origen</span>
                  <Input value="CONTABILIDAD" readOnly className="bg-muted" />
                </label>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-2 text-xs font-medium text-muted-foreground px-1">
                  <span>Cuenta</span>
                  <span>Debe</span>
                  <span>Haber</span>
                  <span>Proyecto</span>
                  <span>Centro de costo</span>
                  <span />
                </div>
                {lines.map((line, index) => (
                  <div key={index} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-2 items-start">
                    <div className="relative">
                      <Input
                        placeholder="Buscar cuenta..."
                        value={accountSearch[index] ?? ""}
                        onChange={(e) => {
                          setAccountSearch(prev => ({ ...prev, [index]: e.target.value }));
                          if (!e.target.value) updateLine(index, "accountId", "");
                        }}
                        onFocus={() => setAccountSearch(prev => ({ ...prev, [index]: prev[index] ?? "" }))}
                      />
                      {line.accountId && !accountSearch[index] && (
                        <div className="absolute inset-0 flex items-center px-3 text-sm pointer-events-none bg-background rounded-md border">
                          {accounts.find(a => a.id === line.accountId)?.code ?? ""} — {accounts.find(a => a.id === line.accountId)?.name ?? ""}
                        </div>
                      )}
                      {(accountSearch[index] ?? "") !== "" && (
                        <div className="absolute z-10 mt-1 max-h-48 w-full overflow-y-auto rounded-md border bg-background shadow-lg">
                          {getFilteredAccounts(index).slice(0, 50).map(a => (
                            <button
                              key={a.id}
                              type="button"
                              className="w-full px-3 py-1.5 text-left text-sm hover:bg-muted/50"
                              onClick={() => {
                                updateLine(index, "accountId", a.id);
                                setAccountSearch(prev => ({ ...prev, [index]: "" }));
                              }}
                            >
                              <span className="font-mono">{a.code}</span> — {a.name}
                            </button>
                          ))}
                          {getFilteredAccounts(index).length === 0 && (
                            <p className="px-3 py-2 text-xs text-muted-foreground">Sin resultados</p>
                          )}
                        </div>
                      )}
                    </div>
                    <Input type="number" min="0" step="0.01"
                      placeholder="0.00" value={line.debit}
                      onChange={(e) => updateLine(index, "debit", e.target.value)} />
                    <Input type="number" min="0" step="0.01"
                      placeholder="0.00" value={line.credit}
                      onChange={(e) => updateLine(index, "credit", e.target.value)} />
                    <select
                      className="rounded-md border bg-background px-2 py-2 text-sm h-10"
                      value={line.projectId}
                      onChange={(e) => updateLine(index, "projectId", e.target.value)}
                    >
                      <option value="">—</option>
                      {projects.map(c => (
                        <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                      ))}
                    </select>
                    <select
                      className="rounded-md border bg-background px-2 py-2 text-sm h-10"
                      value={line.costCenterId}
                      onChange={(e) => updateLine(index, "costCenterId", e.target.value)}
                    >
                      <option value="">—</option>
                      {centers.map(c => (
                        <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                      ))}
                    </select>
                    <Button variant="outline" size="sm" className="h-10"
                      disabled={lines.length <= 2}
                      onClick={() => setLines(prev => prev.filter((_, i) => i !== index))}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm"
                  disabled={lines.length >= 100}
                  onClick={() => setLines(prev => [...prev, emptyLine()])}>
                  + Añadir línea
                </Button>
              </div>
            </fieldset>

            <div className="grid gap-3 rounded-lg bg-muted p-4 sm:grid-cols-3">
              <div>Debe: <strong>${(debitTotal / 100).toFixed(2)}</strong></div>
              <div>Haber: <strong>${(creditTotal / 100).toFixed(2)}</strong></div>
              <div>Diferencia: <strong>${(Math.abs(debitTotal - creditTotal) / 100).toFixed(2)}</strong></div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
              <Button
                className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                disabled={!valid || busy}
                onClick={save}
              >
                {busy ? "Guardando..." : "Guardar borrador"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-3 py-3 text-left font-medium w-12">#</th>
                  <th className="px-3 py-3 text-left font-medium">Fecha</th>
                  <th className="px-3 py-3 text-left font-medium">Registro</th>
                  <th className="px-3 py-3 text-left font-medium">Secuencial</th>
                  <th className="px-3 py-3 text-left font-medium">Origen</th>
                  <th className="px-3 py-3 text-left font-medium">Ref. origen</th>
                  <th className="px-3 py-3 text-right font-medium">Debe</th>
                  <th className="px-3 py-3 text-right font-medium">Haber</th>
                  <th className="px-3 py-3 text-center font-medium">Actualizaciones</th>
                  <th className="px-3 py-3 text-center font-medium">Trazabilidad</th>
                  <th className="px-3 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-muted-foreground">
                      No hay asientos contables registrados.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry, idx) => {
                    const status = STATUS_LABELS[entry.status] ?? { label: entry.status, className: "bg-gray-100" };
                    const rowNum = (page - 1) * pageSz + idx + 1;
                    const modified = wasModified(entry);
                    return (
                      <tr key={entry.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="px-3 py-2 text-muted-foreground">{rowNum}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(entry.date)}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs">{entry.number}</span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${status.className}`}>
                              {status.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {sequentialFromNumber(entry.number)}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {SOURCE_LABELS[entry.sourceType] ?? entry.sourceType}
                        </td>
                        <td className="px-3 py-2 text-xs text-muted-foreground max-w-[120px] truncate">
                          {entry.sourceId ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs">
                          {formatAmount(entry.totalDebit)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs">
                          {formatAmount(entry.totalCredit)}
                        </td>
                        <td className="px-3 py-2 text-center">
                          {modified ? (
                            <button
                              className="inline-flex items-center gap-1 text-xs text-amber-700 hover:underline"
                              onClick={() => showHistory(entry)}
                            >
                              <History className="h-3 w-3" /> Modificado
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">SIN MODIFICACIONES</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center">
                          <Button
                            size="sm" variant="ghost"
                            onClick={() => showTrace(entry)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                        <td className="px-3 py-2 text-right relative">
                          <Button
                            size="sm" variant="ghost"
                            onClick={() => setActionMenuId(actionMenuId === entry.id ? null : entry.id)}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                          {actionMenuId === entry.id && (
                            <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-md border bg-background shadow-lg">
                              <button
                                className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50"
                                onClick={() => printPdf(entry.id)}
                              >
                                <Printer className="h-3.5 w-3.5" /> Imprimir
                              </button>
                              {canWrite && entry.status === "DRAFT" && entry.sourceType === "MANUAL" && (
                                <button
                                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50"
                                  onClick={() => editEntry(entry)}
                                >
                                  <Pencil className="h-3.5 w-3.5" /> Editar
                                </button>
                              )}
                              {canWrite && (
                                <button
                                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted/50"
                                  onClick={() => duplicateEntry(entry)}
                                >
                                  <Copy className="h-3.5 w-3.5" /> Duplicar
                                </button>
                              )}
                              {canWrite && entry.status === "DRAFT" && entry.sourceType === "MANUAL" && (
                                <button
                                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-green-700 hover:bg-muted/50"
                                  onClick={() => {
                                    setActionMenuId(null);
                                    postEntry(entry.id);
                                  }}
                                >
                                  <FileText className="h-3.5 w-3.5" /> Contabilizar
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            {total} registro{total !== 1 ? "s" : ""}
          </span>
          <select
            className="rounded-md border bg-background px-2 py-1 text-sm"
            value={pageSz}
            onChange={(e) => changePageSize(Number(e.target.value))}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="text-muted-foreground">por página</span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1 || busy} onClick={() => goPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span>Página {page} de {totalPg || 1}</span>
          <Button size="sm" variant="outline" disabled={page >= totalPg || busy} onClick={() => goPage(page + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {traceEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-2xl max-h-[80vh] overflow-y-auto">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  Trazabilidad — {traceEntry.number}
                </h2>
                <Button size="sm" variant="ghost" onClick={() => setTraceEntry(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {traceLoading ? (
                <p className="text-sm text-muted-foreground py-4 text-center">Consultando relaciones...</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/50">
                      <th className="px-3 py-2 text-left font-medium">#</th>
                      <th className="px-3 py-2 text-left font-medium">Módulo</th>
                      <th className="px-3 py-2 text-left font-medium">Referencia</th>
                      <th className="px-3 py-2 text-left font-medium">Origen</th>
                      <th className="px-3 py-2 text-left font-medium">Relación</th>
                      <th className="px-3 py-2 text-center font-medium">PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {traceItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-muted-foreground text-xs">
                          Sin documentos relacionados.
                        </td>
                      </tr>
                    ) : (
                      traceItems.map((item, idx) => (
                        <tr key={idx} className="border-b last:border-0">
                          <td className="px-3 py-2">{idx + 1}</td>
                          <td className="px-3 py-2">{item.module}</td>
                          <td className="px-3 py-2 font-mono text-xs">{item.reference}</td>
                          <td className="px-3 py-2 text-xs">{item.origin}</td>
                          <td className="px-3 py-2 text-xs">{item.relation}</td>
                          <td className="px-3 py-2 text-center">
                            {item.pdfUrl ? (
                              <a
                                href={item.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center text-[#FF0099] hover:underline"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            ) : null}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
              <div className="rounded-lg border p-3">
                <h3 className="mb-2 text-sm font-medium">Detalle del asiento</h3>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="pb-1 text-left">Cuenta</th>
                      <th className="pb-1 text-right">Débito</th>
                      <th className="pb-1 text-right">Crédito</th>
                      <th className="pb-1 text-left">Proyecto</th>
                      <th className="pb-1 text-left">Centro costo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {traceEntry.lines.map((l) => (
                      <tr key={l.id} className="border-b last:border-0">
                        <td className="py-1 font-mono">{l.account.code} {l.account.name}</td>
                        <td className="py-1 text-right">{formatAmount(l.debit)}</td>
                        <td className="py-1 text-right">{formatAmount(l.credit)}</td>
                        <td className="py-1 text-xs text-muted-foreground">
                          {l.project ? `${l.project.code} — ${l.project.name}` : "—"}
                        </td>
                        <td className="py-1 text-xs text-muted-foreground">
                          {l.costCenter ? `${l.costCenter.code} — ${l.costCenter.name}` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setTraceEntry(null)}>
                  Cerrar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {historyEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg max-h-[80vh] overflow-y-auto">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  Historial — {historyEntry.number}
                </h2>
                <Button size="sm" variant="ghost" onClick={() => setHistoryEntry(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              {historyLogs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Sin registros de auditoría.</p>
              ) : (
                <div className="space-y-3">
                  {historyLogs.map((log) => (
                    <div key={log.id} className="rounded-lg border p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      {log.user && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Por: {log.user.name || log.user.email || "Usuario"}
                        </p>
                      )}
                      {log.metadata && (
                        <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                          {log.metadata.previousDescription &&
                            log.metadata.previousDescription !== log.metadata.nextDescription && (
                              <p>Descripción: &ldquo;{log.metadata.previousDescription}&rdquo; → &ldquo;{log.metadata.nextDescription}&rdquo;</p>
                            )}
                          {log.metadata.previousDate &&
                            log.metadata.previousDate !== log.metadata.nextDate && (
                              <p>Fecha: {log.metadata.previousDate.slice(0, 10)} → {log.metadata.nextDate?.slice(0, 10)}</p>
                            )}
                          {log.metadata.previousDebit &&
                            log.metadata.previousDebit !== log.metadata.nextDebit && (
                              <p>Débito: {log.metadata.previousDebit} → {log.metadata.nextDebit}</p>
                            )}
                          {log.metadata.previousCredit &&
                            log.metadata.previousCredit !== log.metadata.nextCredit && (
                              <p>Crédito: {log.metadata.previousCredit} → {log.metadata.nextCredit}</p>
                            )}
                          {log.metadata.reason && (
                            <p>Motivo: {log.metadata.reason}</p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setHistoryEntry(null)}>
                  Cerrar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
