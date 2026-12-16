"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Account = { id: string; code: string; name: string };

type Mapping = {
  id: string;
  key: string;
  accountId: string;
  account: Account;
};

type Props = {
  canWrite: boolean;
  autoPostingEnabled: boolean;
  tabs: Record<string, string[]>;
  labels: Record<string, string>;
  initialMappings: Mapping[];
  accounts: Account[];
  hasPlan: boolean;
};

export function ParametersClient({
  initialMappings, accounts, hasPlan, canWrite,
  autoPostingEnabled, tabs: TABS, labels: KEY_LABELS,
}: Props) {
  const [activeTab, setActiveTab] = useState(Object.keys(TABS)[0]);
  const [mappingState, setMappingState] = useState<Record<string, string>>(() => {
    const state: Record<string, string> = {};
    for (const m of initialMappings) state[m.key] = m.accountId;
    return state;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [automatic, setAutomatic] = useState(autoPostingEnabled);

  async function request(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || `Error HTTP ${res.status}`);
    }
    return data;
  }

  async function changeAutomatic() {
    if (!canWrite || saving) return;
    if (!window.confirm(
      automatic
        ? "¿Confirmas desactivar la contabilización automática?"
        : "¿Confirmas activar la contabilización automática? Verifica previamente todas las cuentas y períodos."
    )) return;

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const data = await request("/api/accounting/settings", {
        autoPostingEnabled: !automatic,
      });
      setAutomatic(data.autoPostingEnabled);
      setSuccess("Configuración guardada correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de configuración.");
    } finally {
      setSaving(false);
    }
  }

  if (!hasPlan) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">
          Configura un plan de cuentas antes de definir parámetros contables.
        </CardContent>
      </Card>
    );
  }

  async function save() {
    if (!canWrite || saving) return;
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const keys = TABS[activeTab];
      const mappings = keys
        .filter(key => mappingState[key])
        .map(key => ({ key, accountId: mappingState[key] }));

      const removed = initialMappings.filter(m =>
        keys.includes(m.key) && !mappingState[m.key]
      );

      if (removed.length) {
        throw new Error("No se puede quitar una cuenta asignada desde esta operación. Selecciona una cuenta de reemplazo.");
      }

      if (!mappings.length) {
        throw new Error("Selecciona al menos una cuenta.");
      }

      await request("/api/accounting/parameters", { mappings });
      setSuccess("Parámetros guardados correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <h2 className="font-semibold">Contabilización automática</h2>
            <p className="text-sm text-muted-foreground">
              Estado: {automatic ? "Activa" : "Inactiva"}
            </p>
          </div>
          {canWrite && (
            <Button variant="outline" disabled={saving}
              onClick={changeAutomatic}>
              {automatic ? "Desactivar" : "Activar"}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        {Object.keys(TABS).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === tab
                ? "bg-blue-600 text-white"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="space-y-3">
            {TABS[activeTab].map((key) => (
              <div key={key} className="flex items-center gap-4">
                <label className="min-w-[200px] text-sm font-medium">
                  {KEY_LABELS[key] ?? key}
                </label>
                <select
                  disabled={!canWrite || saving}
                  value={mappingState[key] ?? ""}
                  onChange={(e) =>
                    setMappingState((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="flex-1 rounded border px-3 py-2 text-sm"
                >
                  <option value="">— Sin asignar —</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={save} disabled={saving || !canWrite}>
              {saving ? "Guardando..." : "Guardar"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
