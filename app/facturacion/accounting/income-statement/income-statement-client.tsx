"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReportDownload } from "../report-download";
import { ComparativeReport } from "../comparative-report";

type Row = {
  code: string;
  name: string;
  level: number;
  isGroup: boolean;
  balance: string;
};

type Result = {
  rows: Row[];
  netIncome: string;
};

export function IncomeStatementClient() {
  const [dateFrom, setDateFrom] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guayaquil", year: "numeric"
    }).format(new Date()) + "-01-01"
  );
  const [dateTo, setDateTo] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Guayaquil",
      year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date())
  );
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consulted, setConsulted] = useState(false);
  const [generatedFilters, setGeneratedFilters] = useState<{
    dateFrom: string;
    dateTo: string;
    accountId?: string;
  } | null>(null);


  async function load() {
    setError("");
    setConsulted(false);
    setGeneratedFilters(null);
    setResult(null);
    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      setError("Completa los filtros y verifica el rango de fechas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
      `/api/accounting/reports/income-statement?dateFrom=${dateFrom}&dateTo=${dateTo}`,
    );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.message || data.error ||
          `No se pudo generar el reporte (HTTP ${res.status}).`
        );
      }
      setResult(data);
      setGeneratedFilters({
        dateFrom: dateFrom, dateTo,
      });
      setConsulted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message :
        "No se pudo consultar el reporte.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Desde</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Hasta</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <Button onClick={load} disabled={loading}>
            {loading ? "Cargando..." : "Generar"}
          </Button>
        </CardContent>
      </Card>



      {consulted && generatedFilters && !loading && !error && (
        generatedFilters.dateFrom === dateFrom && generatedFilters.dateTo === dateTo ? (
          <ReportDownload
            report="income-statement"
            dateFrom={generatedFilters.dateFrom}
            dateTo={generatedFilters.dateTo}
            accountId={generatedFilters.accountId}
            pdf={true}
          />
        ) : (
          <p className="text-sm text-amber-700">
            Los filtros cambiaron. Genera nuevamente el reporte antes de exportar.
          </p>
        )
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {!consulted && !loading && !error && (
        <p className="text-sm text-muted-foreground">
          Selecciona los filtros y genera el reporte contable.
        </p>
      )}

      {consulted && !error && (
        <p className="text-sm text-muted-foreground">
          Reporte generado para las fechas seleccionadas.
        </p>
      )}
      {result &&
        generatedFilters?.dateFrom === dateFrom &&
        generatedFilters?.dateTo === dateTo && (
          <ComparativeReport
            report="income-statement"
            dateFrom={dateFrom}
            dateTo={dateTo}
          />
      )}

      {result &&
        generatedFilters?.dateFrom === dateFrom &&
        generatedFilters?.dateTo === dateTo && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium">Código</th>
                  <th className="px-4 py-3 text-left font-medium">Cuenta</th>
                  <th className="px-4 py-3 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2 font-mono text-xs">{row.code}</td>
                    <td className="px-4 py-2">
                      <span
                        style={{ paddingLeft: `${(row.level - 1) * 12}px` }}
                        className={row.isGroup ? "font-semibold" : ""}
                      >
                        {row.name}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right font-mono text-xs">
                      {Number(row.balance).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-muted/50 font-semibold">
                  <td className="px-4 py-3" colSpan={2}>
                    {Number(result.netIncome) >= 0 ? "Utilidad neta" : "Pérdida neta"}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">
                    {Number(result.netIncome).toFixed(2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
