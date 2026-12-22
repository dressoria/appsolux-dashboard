"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, FileSpreadsheet, FileText } from "lucide-react";

type CostCenter = { id: string; code: string; name: string; type: string };
type Row = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean; rootType: string; balance: string;
};
type Result = { rows: Row[]; totalIncome: string; totalExpenses: string; netResult: string };

const fmt = (n: number | string) => Number(n).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function IncomeStatementClient({ costCenters }: { costCenters: CostCenter[] }) {
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const yearStart = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric" }).format(new Date()) + "-01-01";
  const monthStart = () => { const d = new Date(); return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit" }).format(d) + "-01"; };

  const [periodType, setPeriodType] = useState("year");
  const [dateFrom, setDateFrom] = useState(yearStart);
  const [dateTo, setDateTo] = useState(today);
  const [projectId, setProjectId] = useState("");
  const [costCenterId, setCostCenterId] = useState("");

  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consulted, setConsulted] = useState(false);
  const [exporting, setExporting] = useState(false);

  const projects = costCenters.filter(c => c.type === "PROJECT");
  const centers = costCenters.filter(c => c.type === "COST_CENTER");

  function onPeriodChange(val: string) {
    setPeriodType(val);
    if (val === "month") { setDateFrom(monthStart()); setDateTo(today()); }
    else if (val === "year") { setDateFrom(yearStart()); setDateTo(today()); }
  }

  function buildParams() {
    const p = new URLSearchParams({ dateFrom, dateTo });
    if (projectId) p.set("projectId", projectId);
    if (costCenterId) p.set("costCenterId", costCenterId);
    return p;
  }

  async function load() {
    setError(""); setConsulted(false); setResult(null);
    if (!dateFrom || !dateTo || dateFrom > dateTo) { setError("Verifica el rango de fechas."); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/reports/income-statement?${buildParams()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al generar el reporte.");
      setResult(data); setConsulted(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setLoading(false); }
  }

  async function download(format: "xlsx" | "pdf") {
    setExporting(true);
    try {
      const p = buildParams(); p.set("report", "income-statement"); p.set("format", format);
      const res = await fetch(`/api/accounting/reports/export?${p}`, { cache: "no-store" });
      if (!res.ok) { const d = await res.json().catch(() => null); throw new Error(d?.error || "Error."); }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = `estado-resultados.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(err instanceof Error ? err.message : "Error."); }
    finally { setExporting(false); }
  }

  const incomeRows = result?.rows.filter(r => r.rootType === "INCOME") ?? [];
  const expenseRows = result?.rows.filter(r => r.rootType === "COST_EXPENSE") ?? [];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Período</label>
            <select className="h-9 rounded-md border px-3 text-sm" value={periodType} onChange={e => onPeriodChange(e.target.value)}>
              <option value="month">Mes actual</option>
              <option value="year">Año actual</option>
              <option value="custom">Personalizado</option>
            </select>
          </div>
          {periodType === "custom" && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Desde</label>
                <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Hasta</label>
                <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} />
              </div>
            </>
          )}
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
      {consulted && result && result.rows.length === 0 && (
        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">No existen movimientos contabilizados.</CardContent></Card>
      )}

      {result && result.rows.length > 0 && (
        <>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-[#000345]/5">
                    <th className="px-3 py-3 text-left font-medium">Cód. F101</th>
                    <th className="px-3 py-3 text-left font-medium">Código</th>
                    <th className="px-3 py-3 text-left font-medium">Nombre cuenta</th>
                    <th className="px-3 py-3 text-right font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {incomeRows.length > 0 && (
                    <tr className="bg-[#000345]/10"><td colSpan={4} className="px-3 py-2 font-semibold text-[#000345]">INGRESOS</td></tr>
                  )}
                  {incomeRows.map(r => (
                    <tr key={r.accountId} className={`border-b last:border-0 ${r.isGroup ? "bg-muted/30 font-semibold" : "hover:bg-muted/10"}`}>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{r.f101Code ?? ""}</td>
                      <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-3 py-2" style={{ paddingLeft: `${12 + (r.level - 1) * 16}px` }}>{r.name}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                  {expenseRows.length > 0 && (
                    <tr className="bg-[#000345]/10"><td colSpan={4} className="px-3 py-2 font-semibold text-[#000345]">COSTOS Y GASTOS</td></tr>
                  )}
                  {expenseRows.map(r => (
                    <tr key={r.accountId} className={`border-b last:border-0 ${r.isGroup ? "bg-muted/30 font-semibold" : "hover:bg-muted/10"}`}>
                      <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{r.f101Code ?? ""}</td>
                      <td className="px-3 py-2 font-mono text-xs">{r.code}</td>
                      <td className="px-3 py-2" style={{ paddingLeft: `${12 + (r.level - 1) * 16}px` }}>{r.name}</td>
                      <td className="px-3 py-2 text-right font-mono text-xs">{fmt(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card className="border-2">
            <CardContent className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg bg-green-50 p-3 text-center">
                <p className="text-xs text-muted-foreground">Total ingresos</p>
                <p className="text-lg font-semibold text-green-700">${fmt(result.totalIncome)}</p>
              </div>
              <div className="rounded-lg bg-red-50 p-3 text-center">
                <p className="text-xs text-muted-foreground">Total costos y gastos</p>
                <p className="text-lg font-semibold text-red-700">${fmt(result.totalExpenses)}</p>
              </div>
              <div className={`rounded-lg p-3 text-center ${Number(result.netResult) >= 0 ? "bg-green-100" : "bg-red-100"}`}>
                <p className="text-xs text-muted-foreground">
                  {Number(result.netResult) >= 0 ? "UTILIDAD DEL EJERCICIO" : "PÉRDIDA DEL EJERCICIO"}
                </p>
                <p className={`text-lg font-bold ${Number(result.netResult) >= 0 ? "text-green-800" : "text-red-800"}`}>
                  ${fmt(result.netResult)}
                </p>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
