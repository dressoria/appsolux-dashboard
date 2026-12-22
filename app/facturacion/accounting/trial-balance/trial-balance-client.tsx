"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, FileSpreadsheet, FileText } from "lucide-react";

type CostCenter = { id: string; code: string; name: string; type: string };
type Row = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean;
  saldoAnterior: string; debit: string; credit: string;
  deudor: string; acreedor: string;
};
type Totals = { saldoAnterior: string; debit: string; credit: string; deudor: string; acreedor: string };

const fmt = (n: number | string) => Number(n).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function TrialBalanceClient({ costCenters }: { costCenters: CostCenter[] }) {
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const yearStart = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric" }).format(new Date()) + "-01-01";

  const [dateFrom, setDateFrom] = useState(yearStart);
  const [dateTo, setDateTo] = useState(today);
  const [projectId, setProjectId] = useState("");
  const [costCenterId, setCostCenterId] = useState("");
  const [includeZeros, setIncludeZeros] = useState(false);

  const [rows, setRows] = useState<Row[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consulted, setConsulted] = useState(false);
  const [exporting, setExporting] = useState(false);

  const projects = costCenters.filter(c => c.type === "PROJECT");
  const centers = costCenters.filter(c => c.type === "COST_CENTER");

  function buildParams() {
    const p = new URLSearchParams({ dateFrom, dateTo });
    if (projectId) p.set("projectId", projectId);
    if (costCenterId) p.set("costCenterId", costCenterId);
    if (includeZeros) p.set("includeZeros", "true");
    return p;
  }

  async function load() {
    setError(""); setConsulted(false); setRows([]); setTotals(null);
    if (!dateFrom || !dateTo || dateFrom > dateTo) { setError("Verifica el rango de fechas."); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/reports/trial-balance?${buildParams()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al generar el reporte.");
      setRows(data.rows); setTotals(data.totals); setConsulted(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setLoading(false); }
  }

  async function download(format: "xlsx" | "pdf") {
    setExporting(true);
    try {
      const p = buildParams(); p.set("report", "trial-balance"); p.set("format", format);
      const res = await fetch(`/api/accounting/reports/export?${p}`, { cache: "no-store" });
      if (!res.ok) { const d = await res.json().catch(() => null); throw new Error(d?.error || "Error."); }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `balance-comprobacion.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setExporting(false); }
  }

  const dbDiff = totals ? Math.abs(Number(totals.debit) - Number(totals.credit)) : 0;
  const drDiff = totals ? Math.abs(Number(totals.deudor) - Number(totals.acreedor)) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Desde</label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Hasta</label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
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
          <div className="flex items-end gap-2 pb-0.5">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input type="checkbox" checked={includeZeros} onChange={e => setIncludeZeros(e.target.checked)} className="rounded" />
              Incluir cuentas en cero
            </label>
          </div>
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
                  <th className="px-2 py-3 text-left font-medium">#</th>
                  <th className="px-2 py-3 text-left font-medium">Código</th>
                  <th className="px-2 py-3 text-left font-medium">Cuenta contable</th>
                  <th className="px-2 py-3 text-right font-medium">Saldo anterior</th>
                  <th className="px-2 py-3 text-right font-medium">Debe</th>
                  <th className="px-2 py-3 text-right font-medium">Haber</th>
                  <th className="px-2 py-3 text-right font-medium">Deudor</th>
                  <th className="px-2 py-3 text-right font-medium">Acreedor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.accountId} className={`border-b last:border-0 ${r.isGroup ? "bg-muted/30 font-semibold" : "hover:bg-muted/10"}`}>
                    <td className="px-2 py-2 text-xs">{i + 1}</td>
                    <td className="px-2 py-2 font-mono text-xs">{r.code}</td>
                    <td className="px-2 py-2" style={{ paddingLeft: `${8 + (r.level - 1) * 16}px` }}>{r.name}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs">{fmt(r.saldoAnterior)}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs">{fmt(r.debit)}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs">{fmt(r.credit)}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs">{fmt(r.deudor)}</td>
                    <td className="px-2 py-2 text-right font-mono text-xs">{fmt(r.acreedor)}</td>
                  </tr>
                ))}
              </tbody>
              {totals && (
                <tfoot>
                  <tr className="border-t-2 bg-[#000345]/5 font-semibold">
                    <td colSpan={3} className="px-2 py-3">TOTAL</td>
                    <td className="px-2 py-3 text-right font-mono text-xs">{fmt(totals.saldoAnterior)}</td>
                    <td className="px-2 py-3 text-right font-mono text-xs">{fmt(totals.debit)}</td>
                    <td className="px-2 py-3 text-right font-mono text-xs">{fmt(totals.credit)}</td>
                    <td className="px-2 py-3 text-right font-mono text-xs">{fmt(totals.deudor)}</td>
                    <td className="px-2 py-3 text-right font-mono text-xs">{fmt(totals.acreedor)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </CardContent>
        </Card>
      )}

      {totals && (dbDiff > 0.01 || drDiff > 0.01) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800">
          {dbDiff > 0.01 && <p>Diferencia Debe/Haber: ${fmt(dbDiff)}</p>}
          {drDiff > 0.01 && <p>Diferencia Deudor/Acreedor: ${fmt(drDiff)}</p>}
        </div>
      )}
    </div>
  );
}
