"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, FileSpreadsheet, FileText, ChevronDown, ChevronRight } from "lucide-react";

type CostCenter = { id: string; code: string; name: string; type: string };
type SummaryRow = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean;
  saldoAnterior: string; debit: string; credit: string; saldo: string;
};
type Totals = { saldoAnterior: string; debit: string; credit: string; saldo: string };
type DetailRow = {
  date: string; entryNumber: string; sequential: number; description: string;
  sourceType: string; sourceId: string | null;
  debit: string; credit: string; runningBalance: string;
};

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: "Manual", OPENING: "Apertura", SALE: "Venta", PURCHASE: "Compra",
  TREASURY: "Tesorería", CLOSING: "Cierre", REVERSAL: "Reversión",
  SALE_CREDIT_NOTE: "NC Venta", SALE_DEBIT_NOTE: "ND Venta",
  PURCHASE_CREDIT_NOTE: "NC Compra", WITHHOLDING_EMITTED: "Ret. Emitida",
  WITHHOLDING_RECEIVED: "Ret. Recibida", BANK_TRANSFER: "Transferencia",
  CARD_SETTLEMENT: "Liq. Tarjeta", CUSTOMER_ADVANCE: "Anticipo Cliente",
  SUPPLIER_ADVANCE: "Anticipo Proveedor",
};

const fmt = (n: number | string) => Number(n).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function LedgerClient({ costCenters }: { costCenters: CostCenter[] }) {
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const yearStart = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric" }).format(new Date()) + "-01-01";

  const [dateFrom, setDateFrom] = useState(yearStart);
  const [dateTo, setDateTo] = useState(today);
  const [sourceType, setSourceType] = useState("");
  const [projectId, setProjectId] = useState("");
  const [costCenterId, setCostCenterId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [accountSearch, setAccountSearch] = useState("");
  const [accounts, setAccounts] = useState<Array<{ id: string; code: string; name: string }>>([]);

  const [rows, setRows] = useState<SummaryRow[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consulted, setConsulted] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailRows, setDetailRows] = useState<DetailRow[]>([]);
  const [detailTotal, setDetailTotal] = useState(0);
  const [detailPage, setDetailPage] = useState(1);
  const [detailSaldoAnt, setDetailSaldoAnt] = useState("0");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSearch, setDetailSearch] = useState("");
  const pageSize = 50;
  const [exporting, setExporting] = useState(false);

  const projects = costCenters.filter(c => c.type === "PROJECT");
  const centers = costCenters.filter(c => c.type === "COST_CENTER");

  async function searchAccounts(q: string) {
    setAccountSearch(q); setAccountId("");
    if (q.length < 2) { setAccounts([]); return; }
    try {
      const res = await fetch(`/api/accounting/accounts/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (res.ok) setAccounts(data);
    } catch { /* ignore */ }
  }

  function buildParams() {
    const p = new URLSearchParams({ dateFrom, dateTo });
    if (sourceType) p.set("sourceType", sourceType);
    if (projectId) p.set("projectId", projectId);
    if (costCenterId) p.set("costCenterId", costCenterId);
    if (accountId) p.set("accountId", accountId);
    return p;
  }

  async function load() {
    setError(""); setConsulted(false); setRows([]); setTotals(null); setExpandedId(null);
    if (!dateFrom || !dateTo || dateFrom > dateTo) { setError("Verifica el rango de fechas."); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/reports/ledger?${buildParams()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al generar el reporte.");
      setRows(data.rows); setTotals(data.totals); setConsulted(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setLoading(false); }
  }

  async function loadDetail(accId: string, page: number, search?: string) {
    setDetailLoading(true);
    try {
      const p = buildParams();
      p.set("accountId", accId); p.set("page", String(page)); p.set("pageSize", String(pageSize));
      if (search) p.set("search", search);
      const res = await fetch(`/api/accounting/reports/ledger/detail?${p}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error.");
      setDetailRows(data.rows); setDetailTotal(data.total); setDetailSaldoAnt(data.saldoAnterior);
      setDetailPage(page);
    } catch { /* ignore */ }
    finally { setDetailLoading(false); }
  }

  function toggleExpand(accId: string, isGroup: boolean) {
    if (isGroup) return;
    if (expandedId === accId) { setExpandedId(null); return; }
    setExpandedId(accId); setDetailSearch(""); setDetailPage(1);
    loadDetail(accId, 1);
  }

  async function download(format: "xlsx" | "pdf") {
    setExporting(true);
    try {
      const p = buildParams(); p.set("report", "ledger"); p.set("format", format);
      const res = await fetch(`/api/accounting/reports/export?${p}`, { cache: "no-store" });
      if (!res.ok) { const d = await res.json().catch(() => null); throw new Error(d?.error || "Error de exportación."); }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `libro-mayor.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setExporting(false); }
  }

  const detailPages = Math.ceil(detailTotal / pageSize);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="relative min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Cuenta contable</label>
            <Input placeholder="Todas — buscar por código o nombre..." value={accountSearch}
              onChange={(e) => searchAccounts(e.target.value)} />
            {accounts.length > 0 && (
              <div className="absolute top-full z-10 mt-1 max-h-48 w-full overflow-y-auto rounded border bg-white shadow-lg">
                {accounts.map(a => (
                  <button key={a.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-muted/50"
                    onClick={() => { setAccountId(a.id); setAccountSearch(`${a.code} ${a.name}`); setAccounts([]); }}>
                    <span className="font-mono">{a.code}</span> {a.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Desde</label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Hasta</label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Origen</label>
            <select className="h-9 rounded-md border px-3 text-sm" value={sourceType} onChange={e => setSourceType(e.target.value)}>
              <option value="">Todos</option>
              {Object.entries(SOURCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {projects.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Proyecto</label>
              <select className="h-9 rounded-md border px-3 text-sm" value={projectId} onChange={e => setProjectId(e.target.value)}>
                <option value="">Todos</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </select>
            </div>
          )}
          {centers.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Centro de costo</label>
              <select className="h-9 rounded-md border px-3 text-sm" value={costCenterId} onChange={e => setCostCenterId(e.target.value)}>
                <option value="">Todos</option>
                {centers.map(c => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </div>
          )}
          <Button onClick={load} disabled={loading} className="bg-[#FF0099] text-white hover:bg-[#FF0099]/90">
            <Search className="mr-1 h-4 w-4" /> {loading ? "Cargando..." : "Buscar"}
          </Button>
        </CardContent>
      </Card>

      {consulted && (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => download("xlsx")}>
            <FileSpreadsheet className="mr-1 h-4 w-4" /> Excel
          </Button>
          <Button size="sm" variant="outline" disabled={exporting} onClick={() => download("pdf")}>
            <FileText className="mr-1 h-4 w-4" /> PDF
          </Button>
        </div>
      )}

      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      {!consulted && !loading && !error && <p className="text-sm text-muted-foreground">Selecciona los filtros y pulsa Buscar.</p>}
      {consulted && rows.length === 0 && (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No existen movimientos contabilizados.</CardContent></Card>
      )}

      {rows.length > 0 && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-[#000345]/5">
                  <th className="w-6 px-2 py-3" />
                  <th className="px-3 py-3 text-left font-medium">#</th>
                  <th className="px-3 py-3 text-left font-medium">Código</th>
                  <th className="px-3 py-3 text-left font-medium">Cuenta contable</th>
                  <th className="px-3 py-3 text-right font-medium">Saldo anterior</th>
                  <th className="px-3 py-3 text-right font-medium">Debe</th>
                  <th className="px-3 py-3 text-right font-medium">Haber</th>
                  <th className="px-3 py-3 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <>
                    <tr key={r.accountId}
                      className={`border-b last:border-0 ${r.isGroup ? "bg-muted/40 font-semibold" : "hover:bg-muted/20 cursor-pointer"}`}
                      onClick={() => toggleExpand(r.accountId, r.isGroup)}>
                      <td className="px-2 py-2 text-center">
                        {!r.isGroup && (expandedId === r.accountId
                          ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                          : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />)}
                      </td>
                      <td className="px-3 py-2 text-xs">{i + 1}</td>
                      <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-3 py-2" style={{ paddingLeft: `${12 + (r.level - 1) * 16}px` }}>{r.name}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs">{fmt(r.saldoAnterior)}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs">{fmt(r.debit)}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs">{fmt(r.credit)}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs font-semibold">{fmt(r.saldo)}</td>
                    </tr>
                    {expandedId === r.accountId && !r.isGroup && (
                      <tr key={`${r.accountId}-detail`}>
                        <td colSpan={8} className="bg-muted/10 p-4">
                          <div className="mb-2 flex items-center gap-2">
                            <Input placeholder="Buscar en detalle..." className="max-w-xs h-8 text-xs" value={detailSearch}
                              onChange={e => setDetailSearch(e.target.value)}
                              onKeyDown={e => { if (e.key === "Enter") loadDetail(r.accountId, 1, detailSearch); }} />
                            <Button size="sm" variant="outline" className="h-8 text-xs"
                              onClick={() => loadDetail(r.accountId, 1, detailSearch)}>Buscar</Button>
                          </div>
                          {detailLoading ? <p className="text-xs text-muted-foreground">Cargando...</p> : (
                            <>
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="border-b bg-[#000345]/5">
                                    <th className="px-2 py-1.5 text-left font-medium">Fecha</th>
                                    <th className="px-2 py-1.5 text-left font-medium">Registro</th>
                                    <th className="px-2 py-1.5 text-left font-medium">Sec.</th>
                                    <th className="px-2 py-1.5 text-left font-medium">Descripción</th>
                                    <th className="px-2 py-1.5 text-left font-medium">Origen</th>
                                    <th className="px-2 py-1.5 text-left font-medium">Referencia</th>
                                    <th className="px-2 py-1.5 text-right font-medium">Debe</th>
                                    <th className="px-2 py-1.5 text-right font-medium">Haber</th>
                                    <th className="px-2 py-1.5 text-right font-medium">Saldo acum.</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {detailPage === 1 && Number(detailSaldoAnt) !== 0 && (
                                    <tr className="border-b bg-muted/20 italic">
                                      <td colSpan={6} className="px-2 py-1.5 text-muted-foreground">Saldo anterior</td>
                                      <td className="px-2 py-1.5 text-right font-mono">—</td>
                                      <td className="px-2 py-1.5 text-right font-mono">—</td>
                                      <td className="px-2 py-1.5 text-right font-mono font-semibold">{fmt(detailSaldoAnt)}</td>
                                    </tr>
                                  )}
                                  {detailRows.map((d, j) => (
                                    <tr key={j} className="border-b last:border-0 hover:bg-muted/10">
                                      <td className="px-2 py-1.5">{new Date(d.date).toLocaleDateString("es-EC", { timeZone: "UTC" })}</td>
                                      <td className="px-2 py-1.5 font-mono">{d.entryNumber}</td>
                                      <td className="px-2 py-1.5">{d.sequential}</td>
                                      <td className="px-2 py-1.5 max-w-[200px] truncate">{d.description}</td>
                                      <td className="px-2 py-1.5">{SOURCE_LABELS[d.sourceType] ?? d.sourceType}</td>
                                      <td className="px-2 py-1.5 font-mono">{d.sourceId ?? "—"}</td>
                                      <td className="px-2 py-1.5 text-right font-mono">{fmt(d.debit)}</td>
                                      <td className="px-2 py-1.5 text-right font-mono">{fmt(d.credit)}</td>
                                      <td className="px-2 py-1.5 text-right font-mono font-semibold">{fmt(d.runningBalance)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              {detailPages > 1 && (
                                <div className="mt-2 flex items-center gap-2 text-xs">
                                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={detailPage <= 1}
                                    onClick={() => loadDetail(r.accountId, detailPage - 1, detailSearch)}>Anterior</Button>
                                  <span>Página {detailPage} de {detailPages} ({detailTotal} registros)</span>
                                  <Button size="sm" variant="outline" className="h-7 text-xs" disabled={detailPage >= detailPages}
                                    onClick={() => loadDetail(r.accountId, detailPage + 1, detailSearch)}>Siguiente</Button>
                                </div>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))}
              </tbody>
              {totals && (
                <tfoot>
                  <tr className="border-t-2 bg-[#000345]/5 font-semibold">
                    <td colSpan={4} className="px-3 py-3">TOTAL</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{fmt(totals.saldoAnterior)}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{fmt(totals.debit)}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{fmt(totals.credit)}</td>
                    <td className="px-3 py-3 text-right font-mono text-xs">{fmt(totals.saldo)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
