"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type F101Row = {
  casillero: string;
  description: string;
  accounts: Array<{ id: string; code: string; name: string }>;
  balance: number;
};

type HomologationStatus = {
  totalCasilleros: number;
  mappedCasilleros: number;
  unmappedCasilleros: number;
  unmappedKeys: string[];
};

type Props = {
  hasPlan: boolean;
  planName: string | null;
};

export function F101Client({ hasPlan, planName }: Props) {
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split("T")[0]);
  const [rows, setRows] = useState<F101Row[] | null>(null);
  const [status, setStatus] = useState<HomologationStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  if (!hasPlan) {
    return (
      <Card>
        <CardContent className="p-6">
          <p className="text-sm text-muted-foreground">
            Configure primero un plan de cuentas para acceder a la homologación F101.
          </p>
        </CardContent>
      </Card>
    );
  }

  async function loadStatus() {
    setLoading(true);
    try {
      const res = await fetch("/api/accounting/reports/f101?mode=status");
      if (res.ok) setStatus(await res.json());
    } finally {
      setLoading(false);
    }
  }

  async function loadReport() {
    setLoading(true);
    try {
      const res = await fetch(`/api/accounting/reports/f101?dateTo=${dateTo}`);
      if (res.ok) {
        const data = await res.json();
        setRows(data.rows);
      }
    } finally {
      setLoading(false);
    }
  }

  const filtered = rows?.filter(
    (r) =>
      !search.trim() ||
      r.casillero.includes(search) ||
      r.description.toLowerCase().includes(search.toLowerCase()),
  );

  const fmt = (n: number) =>
    n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Plan activo: <span className="font-medium text-foreground">{planName}</span>
      </p>

      <div className="flex gap-3 flex-wrap items-end">
        <div>
          <label className="block text-xs text-muted-foreground mb-1">Fecha corte</label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-44" />
        </div>
        <Button onClick={loadReport} disabled={loading}>
          {loading ? "Cargando..." : "Generar F101"}
        </Button>
        <Button variant="outline" onClick={loadStatus} disabled={loading}>
          Estado de homologación
        </Button>
      </div>

      {status && (
        <Card>
          <CardContent className="p-4 space-y-2">
            <h3 className="text-sm font-semibold">Estado de homologación</h3>
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground">Total casilleros</p>
                <p className="text-lg font-semibold">{status.totalCasilleros}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Mapeados</p>
                <p className="text-lg font-semibold text-green-600">{status.mappedCasilleros}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Sin mapear</p>
                <p className="text-lg font-semibold text-orange-600">{status.unmappedCasilleros}</p>
              </div>
            </div>
            {status.unmappedKeys.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Casilleros pendientes: {status.unmappedKeys.join(", ")}
              </p>
            )}
            <div className="w-full bg-muted rounded-full h-2 mt-2">
              <div
                className="bg-green-600 h-2 rounded-full transition-all"
                style={{ width: `${(status.mappedCasilleros / status.totalCasilleros) * 100}%` }}
              />
            </div>
          </CardContent>
        </Card>
      )}

      {rows && (
        <>
          <Input
            placeholder="Buscar casillero o descripción..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left font-medium w-24">Casillero</th>
                    <th className="px-4 py-3 text-left font-medium">Descripción</th>
                    <th className="px-4 py-3 text-left font-medium">Cuentas vinculadas</th>
                    <th className="px-4 py-3 text-right font-medium w-32">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered?.map((row) => (
                    <tr key={row.casillero} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2 font-mono text-xs font-semibold">{row.casillero}</td>
                      <td className="px-4 py-2 text-xs">{row.description}</td>
                      <td className="px-4 py-2">
                        {row.accounts.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {row.accounts.map((a) => (
                              <span key={a.id} className="text-[10px] bg-muted px-1.5 py-0.5 rounded" title={a.name}>
                                {a.code}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-orange-500">Sin cuentas</span>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-xs">
                        {fmt(typeof row.balance === "number" ? row.balance : Number(row.balance))}
                      </td>
                    </tr>
                  ))}
                  {(!filtered || filtered.length === 0) && (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                        {search ? "Sin resultados" : "Sin datos"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
