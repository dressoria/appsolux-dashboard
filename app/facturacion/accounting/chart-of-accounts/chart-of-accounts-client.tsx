"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type Account = {
  id: string;
  code: string;
  name: string;
  rootType: string;
  normalBalance: string;
  level: number;
  isGroup: boolean;
  allowsPosting: boolean;
  active: boolean;
  parentId: string | null;
  f101Code: string | null;
  superciaCode: string | null;
  origin: string | null;
};

type Props = {
  initialAccounts: Account[];
  hasPlan: boolean;
  planName: string | null;
};

const ROOT_TYPE_LABELS: Record<string, string> = {
  ASSET: "Activo",
  LIABILITY: "Pasivo",
  EQUITY: "Patrimonio",
  INCOME: "Ingreso",
  COST_EXPENSE: "Costo/Gasto",
};

const ROOT_TYPE_COLORS: Record<string, string> = {
  ASSET: "text-blue-600 dark:text-blue-400",
  LIABILITY: "text-red-600 dark:text-red-400",
  EQUITY: "text-purple-600 dark:text-purple-400",
  INCOME: "text-green-600 dark:text-green-400",
  COST_EXPENSE: "text-orange-600 dark:text-orange-400",
};

export function ChartOfAccountsClient({ initialAccounts, hasPlan, planName }: Props) {
  const [search, setSearch] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [filterType, setFilterType] = useState<string>("ALL");
  const [initializing, setInitializing] = useState(false);
  const [initResult, setInitResult] = useState<{ created: number; mappingsConfigured: number } | null>(null);

  async function handleInitialize() {
    setInitializing(true);
    try {
      const res = await fetch("/api/accounting/initialize", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setInitResult(data);
        setTimeout(() => window.location.reload(), 1500);
      }
    } finally {
      setInitializing(false);
    }
  }

  async function handleExport() {
    window.open("/api/accounting/reports/export?report=chart", "_blank");
  }

  if (!hasPlan) {
    return (
      <Card>
        <CardContent className="p-6 space-y-4">
          <p className="text-sm text-muted-foreground">
            No hay un plan de cuentas activo. Puede cargar el catálogo ecuatoriano oficial o crear uno vacío.
          </p>
          <div className="flex gap-3">
            <Button onClick={handleInitialize} disabled={initializing}>
              {initializing ? "Inicializando..." : "Cargar Plan Ecuador — NIIF"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                fetch("/api/accounting/plans", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ name: "Plan de cuentas principal" }),
                }).then(() => window.location.reload());
              }}
            >
              Crear plan vacío
            </Button>
          </div>
          {initResult && (
            <p className="text-sm text-green-600">
              {initResult.created} cuentas creadas, {initResult.mappingsConfigured} parámetros configurados.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const typeFiltered =
    filterType === "ALL" ? initialAccounts : initialAccounts.filter((a) => a.rootType === filterType);

  const filtered = search.trim()
    ? typeFiltered.filter(
        (a) =>
          a.code.toLowerCase().includes(search.toLowerCase()) ||
          a.name.toLowerCase().includes(search.toLowerCase()),
      )
    : typeFiltered;

  function toggleGroup(id: string) {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setExpandedGroups(new Set(initialAccounts.filter((a) => a.isGroup).map((a) => a.id)));
  }

  function collapseAll() {
    setExpandedGroups(new Set());
  }

  function isVisible(account: Account): boolean {
    if (!account.parentId) return true;
    if (search.trim()) return true;
    if (filterType !== "ALL") return true;
    const parent = initialAccounts.find((a) => a.id === account.parentId);
    if (!parent) return true;
    return expandedGroups.has(parent.id) && isVisible(parent);
  }

  const visible = filtered.filter(isVisible);
  const totalAccounts = initialAccounts.length;
  const postingAccounts = initialAccounts.filter((a) => a.allowsPosting).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <p className="text-sm text-muted-foreground">
            Plan activo: <span className="font-medium text-foreground">{planName}</span>
            <span className="ml-3">{totalAccounts} cuentas ({postingAccounts} de movimiento)</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            placeholder="Buscar cuenta..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            <option value="ALL">Todas</option>
            <option value="ASSET">Activo</option>
            <option value="LIABILITY">Pasivo</option>
            <option value="EQUITY">Patrimonio</option>
            <option value="INCOME">Ingreso</option>
            <option value="COST_EXPENSE">Costo/Gasto</option>
          </select>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <Button variant="outline" size="sm" onClick={expandAll}>
          Expandir todo
        </Button>
        <Button variant="outline" size="sm" onClick={collapseAll}>
          Contraer todo
        </Button>
        <Button variant="outline" size="sm" onClick={handleExport}>
          Exportar Excel
        </Button>
        <Button variant="outline" size="sm" onClick={handleInitialize} disabled={initializing}>
          {initializing ? "..." : "Restaurar faltantes"}
        </Button>
        {initResult && (
          <span className="text-sm text-green-600 self-center">
            +{initResult.created} cuentas
          </span>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-medium">Código</th>
                <th className="px-4 py-3 text-left font-medium">Nombre</th>
                <th className="px-4 py-3 text-left font-medium">Clasificación</th>
                <th className="px-4 py-3 text-center font-medium">Nat.</th>
                <th className="px-4 py-3 text-center font-medium">Mov.</th>
                <th className="px-4 py-3 text-center font-medium">F101</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((account) => (
                <tr key={account.id} className="border-b last:border-0 hover:bg-muted/30">
                  <td className="px-4 py-2 font-mono text-xs">
                    <span style={{ paddingLeft: `${(account.level - 1) * 16}px` }}>
                      {account.isGroup ? (
                        <button
                          type="button"
                          onClick={() => toggleGroup(account.id)}
                          className="mr-1 text-muted-foreground hover:text-foreground"
                        >
                          {expandedGroups.has(account.id) ? "▼" : "▶"}
                        </button>
                      ) : (
                        <span className="mr-1 inline-block w-[12px]" />
                      )}
                      {account.code}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span className={account.isGroup ? "font-semibold" : ""}>
                      {account.name}
                    </span>
                    {account.origin === "AUXILIARY" && (
                      <span className="ml-2 text-[10px] text-muted-foreground bg-muted px-1 rounded">AUX</span>
                    )}
                  </td>
                  <td className={`px-4 py-2 text-xs ${ROOT_TYPE_COLORS[account.rootType] ?? ""}`}>
                    {ROOT_TYPE_LABELS[account.rootType] ?? account.rootType}
                  </td>
                  <td className="px-4 py-2 text-center text-xs text-muted-foreground">
                    {account.normalBalance === "DEBIT" ? "D" : "H"}
                  </td>
                  <td className="px-4 py-2 text-center text-xs">
                    {account.allowsPosting ? "Sí" : "—"}
                  </td>
                  <td className="px-4 py-2 text-center text-xs text-muted-foreground">
                    {account.f101Code ?? ""}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    {search ? "Sin resultados" : "Plan de cuentas vacío."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
