"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReportDownload } from "../report-download";

type Row = {
  code: string;
  name: string;
  rootType: string;
  level: number;
  isGroup: boolean;
  debitTotal: string;
  creditTotal: string;
  debitBalance: string;
  creditBalance: string;
};

export function TrialBalanceClient() {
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
  const [rows, setRows] = useState<Row[]>([]);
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
    setRows([]);
    if (!dateFrom || !dateTo || dateFrom > dateTo) {
      setError("Completa los filtros y verifica el rango de fechas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
      `/api/accounting/reports/trial-balance?dateFrom=${dateFrom}&dateTo=${dateTo}`,
    );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.message || data.error ||
          `No se pudo generar el reporte (HTTP ${res.status}).`
        );
      }
      setRows(data);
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
            report="trial-balance"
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

      {consulted && rows.length === 0 && (
        <Card>
          <CardContent className="p-6 text-center text-sm text-muted-foreground">
            No existen movimientos contabilizados para los filtros seleccionados.
          </CardContent>
        </Card>
      )}
      {rows.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-3 py-3 text-left font-medium">Código</th>
                  <th className="px-3 py-3 text-left font-medium">Cuenta</th>
                  <th className="px-3 py-3 text-right font-medium">Debe</th>
                  <th className="px-3 py-3 text-right font-medium">Haber</th>
                  <th className="px-3 py-3 text-right font-medium">Saldo deudor</th>
                  <th className="px-3 py-3 text-right font-medium">Saldo acreedor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono text-xs">{row.code}</td>
                    <td className="px-3 py-2">
                      <span
                        style={{ paddingLeft: `${(row.level - 1) * 12}px` }}
                        className={row.isGroup ? "font-semibold" : ""}
                      >
                        {row.name}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{Number(row.debitTotal).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{Number(row.creditTotal).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{Number(row.debitBalance).toFixed(2)}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{Number(row.creditBalance).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
