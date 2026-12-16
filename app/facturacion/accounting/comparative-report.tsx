"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = {
  label: string;
  current: string;
  previous: string;
  difference: string;
  percentage: string | null;
};

type Result = {
  rows: (Row & { accountId: string; code: string })[];
  totals: Row[];
};

export function ComparativeReport({
  report,
  dateFrom,
  dateTo,
}: {
  report: "balance-sheet" | "income-statement";
  dateFrom?: string;
  dateTo: string;
}) {
  const [previousFrom, setPreviousFrom] = useState("");
  const [previousTo, setPreviousTo] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [generated, setGenerated] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const filterKey = JSON.stringify([
    dateFrom, dateTo, previousFrom, previousTo,
  ]);

  async function download() {
    if (busy || !result || generated !== filterKey) return;

    setBusy(true);
    setError("");

    try {
      const params = new URLSearchParams({
        report,
        dateTo,
        previousTo,
        format: "xlsx",
      });

      if (report === "income-statement") {
        params.set("dateFrom", dateFrom ?? "");
        params.set("previousFrom", previousFrom);
      }

      const response = await fetch(
        `/api/accounting/reports/comparative?${params}`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error || "No se pudo exportar.");
      }

      if (!response.headers.get("content-type")?.includes("spreadsheetml")) {
        throw new Error("El archivo recibido no es un Excel válido.");
      }

      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `comparativo-${report}-${dateTo}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de exportación.");
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    if (busy) return;

    setResult(null);
    setError("");
    setBusy(true);

    try {
      const params = new URLSearchParams({
        report,
        dateTo,
        previousTo,
      });

      if (report === "income-statement") {
        params.set("dateFrom", dateFrom ?? "");
        params.set("previousFrom", previousFrom);
      }

      const response = await fetch(
        `/api/accounting/reports/comparative?${params}`,
        { cache: "no-store" },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || "Error al comparar.");
      }

      setResult(data);
      setGenerated(filterKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al comparar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <h2 className="text-lg font-semibold">Comparativo financiero</h2>

        <p className="text-sm text-muted-foreground">
          Compara las fechas del reporte actual con un período anterior.
        </p>

        <div className="flex flex-wrap items-end gap-3">
          {report === "income-statement" && (
            <label className="space-y-1 text-sm">
              <span>Desde anterior</span>
              <Input type="date" disabled={busy}
                value={previousFrom}
                onChange={e => setPreviousFrom(e.target.value)} />
            </label>
          )}

          <label className="space-y-1 text-sm">
            <span>Hasta anterior</span>
            <Input type="date" disabled={busy}
              value={previousTo}
              onChange={e => setPreviousTo(e.target.value)} />
          </label>

          <Button
            disabled={busy || !dateTo || !previousTo ||
              (report === "income-statement" && (!dateFrom || !previousFrom))}
            onClick={load}
            className="bg-[#FF0099] text-white hover:bg-[#D90082]"
          >
            {busy ? "Comparando..." : "Comparar"}
          </Button>
        </div>

        {result && generated === filterKey && (
          <Button variant="outline" size="sm"
            disabled={busy} onClick={download}>
            Exportar comparativo Excel
          </Button>
        )}

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        {result && generated !== filterKey && (
          <p className="text-sm text-amber-700">
            Los filtros cambiaron. Genera nuevamente el comparativo.
          </p>
        )}

        {result && generated === filterKey && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="p-3 text-left">Cuenta</th>
                  <th className="p-3 text-right">Actual</th>
                  <th className="p-3 text-right">Anterior</th>
                  <th className="p-3 text-right">Variación</th>
                  <th className="p-3 text-right">%</th>
                </tr>
              </thead>
              <tbody>
                {[...result.rows, ...result.totals].map((row, index) => (
                  <tr key={index} className="border-b">
                    <td className="p-3">{row.label}</td>
                    <td className="p-3 text-right font-mono">{row.current}</td>
                    <td className="p-3 text-right font-mono">{row.previous}</td>
                    <td className="p-3 text-right font-mono">{row.difference}</td>
                    <td className="p-3 text-right">
                      {row.percentage === null ? "—" : `${row.percentage}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
