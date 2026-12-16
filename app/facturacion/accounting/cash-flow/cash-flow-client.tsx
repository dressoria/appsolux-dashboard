"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReportDownload } from "../report-download";

type Item = { code: string; name: string; amount: string };
type Section = { items: Item[]; total: string };
type Result = {
  operatingActivities: Section;
  investingActivities: Section;
  financingActivities: Section;
  netChange: string;
  openingCash: string;
  closingCash: string;
};

function fmt(v: string) {
  return Number(v).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function SectionTable({ title, section }: { title: string; section: Section }) {
  return (
    <div className="space-y-1">
      <h3 className="px-4 pt-3 text-sm font-semibold">{title}</h3>
      <table className="w-full text-sm">
        <tbody>
          {section.items.map((item, i) => (
            <tr key={i} className="hover:bg-muted/30">
              <td className="px-4 py-1 font-mono text-xs text-muted-foreground w-24">{item.code}</td>
              <td className="px-4 py-1">{item.name}</td>
              <td className="px-4 py-1 text-right font-mono text-xs w-32">{fmt(item.amount)}</td>
            </tr>
          ))}
          <tr className="border-t bg-muted/30">
            <td className="px-4 py-2 font-semibold" colSpan={2}>Subtotal</td>
            <td className="px-4 py-2 text-right font-mono font-semibold">{fmt(section.total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function CashFlowClient() {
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
      const res = await fetch(`/api/accounting/reports/cash-flow?dateFrom=${dateFrom}&dateTo=${dateTo}`);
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
            report="cash-flow"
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
          <CardContent className="p-0 divide-y">
            <SectionTable title="Actividades de operación" section={result.operatingActivities} />
            <SectionTable title="Actividades de inversión" section={result.investingActivities} />
            <SectionTable title="Actividades de financiamiento" section={result.financingActivities} />

            <div className="px-4 py-3 space-y-1">
              <div className="flex justify-between text-sm font-semibold">
                <span>Cambio neto en efectivo</span>
                <span className="font-mono">{fmt(result.netChange)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Efectivo al inicio del período</span>
                <span className="font-mono">{fmt(result.openingCash)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold border-t pt-2">
                <span>Efectivo al final del período</span>
                <span className="font-mono">{fmt(result.closingCash)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
