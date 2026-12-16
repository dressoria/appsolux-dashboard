"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReportDownload } from "../report-download";

type Row = {
  code: string;
  name: string;
  openingBalance: string;
  movements: string;
  closingBalance: string;
};

type Result = {
  rows: Row[];
  totalOpening: string;
  totalMovements: string;
  totalClosing: string;
};

function fmt(v: string) {
  return Number(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function EquityChangesClient() {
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
      const res = await fetch(`/api/accounting/reports/equity-changes?dateFrom=${dateFrom}&dateTo=${dateTo}`);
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
            report="equity-changes"
            dateFrom={generatedFilters.dateFrom}
            dateTo={generatedFilters.dateTo}
            accountId={generatedFilters.accountId}
            pdf={false}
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
      {result && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium">Código</th>
                  <th className="px-4 py-3 text-left font-medium">Cuenta</th>
                  <th className="px-4 py-3 text-right font-medium">Saldo inicial</th>
                  <th className="px-4 py-3 text-right font-medium">Movimientos</th>
                  <th className="px-4 py-3 text-right font-medium">Saldo final</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2 font-mono text-xs">{row.code}</td>
                    <td className="px-4 py-2">{row.name}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs">{fmt(row.openingBalance)}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs">{fmt(row.movements)}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs">{fmt(row.closingBalance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-muted/50">
                  <td className="px-4 py-3 font-semibold" colSpan={2}>TOTAL PATRIMONIO</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{fmt(result.totalOpening)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{fmt(result.totalMovements)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">{fmt(result.totalClosing)}</td>
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
