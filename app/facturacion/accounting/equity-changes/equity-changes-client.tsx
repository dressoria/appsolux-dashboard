"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    if (!dateFrom || !dateTo) return;
    setLoading(true);
    const res = await fetch(`/api/accounting/reports/equity-changes?dateFrom=${dateFrom}&dateTo=${dateTo}`);
    if (res.ok) setResult(await res.json());
    setLoading(false);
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
