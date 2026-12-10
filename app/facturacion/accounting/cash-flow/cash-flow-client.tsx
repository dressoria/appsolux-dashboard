"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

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
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    if (!dateFrom || !dateTo) return;
    setLoading(true);
    const res = await fetch(`/api/accounting/reports/cash-flow?dateFrom=${dateFrom}&dateTo=${dateTo}`);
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
