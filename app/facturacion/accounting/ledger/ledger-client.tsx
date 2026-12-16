"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ReportDownload } from "../report-download";

type LedgerRow = {
  entryNumber: string;
  date: string;
  description: string;
  lineDescription: string | null;
  debit: string;
  credit: string;
  balance: string;
};

export function LedgerClient() {
  const [accountSearch, setAccountSearch] = useState("");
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
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [consulted, setConsulted] = useState(false);
  const [generatedFilters, setGeneratedFilters] = useState<{
    dateFrom: string;
    dateTo: string;
    accountId?: string;
  } | null>(null);

  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [accounts, setAccounts] = useState<Array<{ id: string; code: string; name: string }>>([]);

  async function searchAccounts(query: string) {
    setAccountSearch(query);
    setSelectedAccountId("");
    if (query.length < 2) { setAccounts([]); return; }
    setError("");
    setAccounts([]);
    try {
      const res = await fetch(`/api/accounting/accounts/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Error al buscar cuentas.");
      setAccounts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al buscar cuentas.");
    }
  }

  async function loadLedger() {
    setError("");
    setConsulted(false);
    setGeneratedFilters(null);
    setRows([]);
    if (!selectedAccountId || !dateFrom || !dateTo || dateFrom > dateTo) {
      setError("Completa los filtros y verifica el rango de fechas.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
      `/api/accounting/reports/ledger?accountId=${selectedAccountId}&dateFrom=${dateFrom}&dateTo=${dateTo}`,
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
        dateFrom: dateFrom, dateTo, accountId: selectedAccountId,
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
          <div className="relative min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Cuenta</label>
            <Input
              placeholder="Buscar cuenta..."
              value={accountSearch}
              onChange={(e) => searchAccounts(e.target.value)}
            />
            {accounts.length > 0 && (
              <div className="absolute top-full z-10 mt-1 max-h-48 w-full overflow-y-auto rounded border bg-white shadow-lg">
                {accounts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-muted/50"
                    onClick={() => {
                      setSelectedAccountId(a.id);
                      setAccountSearch(`${a.code} ${a.name}`);
                      setAccounts([]);
                    }}
                  >
                    <span className="font-mono">{a.code}</span> {a.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Desde</label>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Hasta</label>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <Button onClick={loadLedger} disabled={loading || !selectedAccountId}>
            {loading ? "Cargando..." : "Consultar"}
          </Button>
        </CardContent>
      </Card>


      {consulted && generatedFilters && !loading && !error && (
        generatedFilters.dateFrom === dateFrom && generatedFilters.dateTo === dateTo && generatedFilters.accountId === selectedAccountId ? (
          <ReportDownload
            report="ledger"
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
                  <th className="px-4 py-3 text-left font-medium">Fecha</th>
                  <th className="px-4 py-3 text-left font-medium">Asiento</th>
                  <th className="px-4 py-3 text-left font-medium">Descripción</th>
                  <th className="px-4 py-3 text-right font-medium">Débito</th>
                  <th className="px-4 py-3 text-right font-medium">Crédito</th>
                  <th className="px-4 py-3 text-right font-medium">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="px-4 py-2 text-xs">{new Date(row.date).toLocaleDateString("es-EC", { timeZone: "UTC" })}</td>
                    <td className="px-4 py-2 font-mono text-xs">{row.entryNumber}</td>
                    <td className="px-4 py-2 text-xs">{row.lineDescription ?? row.description}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs">{Number(row.debit).toFixed(2)}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs">{Number(row.credit).toFixed(2)}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs font-semibold">{Number(row.balance).toFixed(2)}</td>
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
