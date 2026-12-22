"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Settings,
  Wallet,
  Package,
  Receipt,
  BookOpen,
  CreditCard,
  Search,
  Check,
  X,
  ChevronDown,
} from "lucide-react";
import type { TabSection } from "@/lib/core/accounting-parameters";

type Account = { id: string; code: string; name: string; rootType?: string };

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
  sections: Record<string, TabSection[]>;
  labels: Record<string, string>;
  natureMap: Record<string, string | null>;
  natureLabels: Record<string, string>;
  initialMappings: Mapping[];
  accounts: Account[];
  hasPlan: boolean;
};

const TAB_ICONS: Record<string, typeof Settings> = {
  General: Settings,
  Cartera: Wallet,
  Inventario: Package,
  Impuestos: Receipt,
  "Cuentas y cierre": BookOpen,
  Tarjetas: CreditCard,
};

function AccountSelector({
  accounts,
  value,
  onChange,
  disabled,
  expectedNature,
  natureLabels,
}: {
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
  expectedNature: string | null;
  natureLabels: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const selected = accounts.find((a) => a.id === value);
  const lowerSearch = search.toLowerCase();
  const filtered = search
    ? accounts.filter(
        (a) =>
          a.code.toLowerCase().includes(lowerSearch) ||
          a.name.toLowerCase().includes(lowerSearch),
      )
    : accounts;

  const hasNatureMismatch =
    selected && expectedNature && selected.rootType && selected.rootType !== expectedNature;

  return (
    <div ref={ref} className="relative flex-1">
      <button
        type="button"
        disabled={disabled}
        onClick={() => { setOpen(!open); setSearch(""); }}
        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
          hasNatureMismatch
            ? "border-red-300 bg-red-50"
            : value
            ? "border-gray-300 bg-white"
            : "border-dashed border-gray-300 bg-gray-50"
        } ${disabled ? "cursor-not-allowed opacity-60" : "hover:border-gray-400"}`}
      >
        <span className={value ? "text-gray-900" : "text-gray-400"}>
          {selected ? `${selected.code} – ${selected.name}` : "Sin configurar"}
        </span>
        <ChevronDown className="ml-2 h-4 w-4 shrink-0 text-gray-400" />
      </button>

      {hasNatureMismatch && (
        <p className="mt-1 text-xs text-red-600">
          Incompatible: se esperaba{" "}
          {expectedNature ? natureLabels[expectedNature] ?? expectedNature : ""}, pero la
          cuenta es{" "}
          {selected?.rootType ? natureLabels[selected.rootType] ?? selected.rootType : ""}.
        </p>
      )}

      {selected && !hasNatureMismatch && (
        <p className="mt-1 text-xs text-gray-500">{selected.code}</p>
      )}

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b px-3 py-2">
            <Search className="h-4 w-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código o nombre…"
              className="flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-gray-400"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")}>
                <X className="h-3 w-3 text-gray-400" />
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-sm text-gray-400">
                Sin resultados
              </p>
            ) : (
              filtered.slice(0, 100).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    onChange(a.id);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-gray-50 ${
                    a.id === value ? "bg-blue-50 text-blue-700" : "text-gray-700"
                  }`}
                >
                  {a.id === value && <Check className="h-3 w-3 shrink-0" />}
                  <span className={a.id === value ? "" : "ml-5"}>
                    {a.code} – {a.name}
                  </span>
                </button>
              ))
            )}
            {filtered.length > 100 && (
              <p className="px-3 py-2 text-center text-xs text-gray-400">
                Refina la búsqueda para ver más resultados
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ParametersClient({
  initialMappings,
  accounts,
  hasPlan,
  canWrite,
  autoPostingEnabled,
  tabs: TABS,
  sections: SECTIONS,
  labels: KEY_LABELS,
  natureMap,
  natureLabels,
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

  const accountById = useCallback(
    (id: string) => accounts.find((a) => a.id === id),
    [accounts],
  );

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
    if (
      !window.confirm(
        automatic
          ? "¿Confirmas desactivar la contabilización automática?"
          : "¿Confirmas activar la contabilización automática? Verifica previamente todas las cuentas y períodos.",
      )
    )
      return;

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

  function hasNatureViolation(): string | null {
    const keys = TABS[activeTab];
    for (const key of keys) {
      const accountId = mappingState[key];
      if (!accountId) continue;
      const account = accountById(accountId);
      if (!account?.rootType) continue;
      const expected = natureMap[key];
      if (expected && account.rootType !== expected) {
        return `${KEY_LABELS[key] ?? key}: se esperaba ${natureLabels[expected] ?? expected} pero la cuenta seleccionada es ${natureLabels[account.rootType] ?? account.rootType}.`;
      }
    }
    return null;
  }

  async function save() {
    if (!canWrite || saving) return;

    const violation = hasNatureViolation();
    if (violation) {
      setError(violation);
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const keys = TABS[activeTab];
      const mappings = keys
        .filter((key) => mappingState[key])
        .map((key) => ({ key, accountId: mappingState[key] }));

      if (!mappings.length) {
        setSuccess("No hay cuentas configuradas en esta pestaña.");
        setSaving(false);
        return;
      }

      await request("/api/accounting/parameters", { mappings });
      setSuccess("Parámetros contables guardados correctamente.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setSaving(false);
    }
  }

  const tabSections = SECTIONS[activeTab] ?? [];

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-red-50 p-4 text-sm text-red-700"
        >
          <X className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg bg-green-50 p-4 text-sm text-green-700"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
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
            <Button variant="outline" disabled={saving} onClick={changeAutomatic}>
              {automatic ? "Desactivar" : "Activar"}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        {Object.keys(TABS).map((tab) => {
          const Icon = TAB_ICONS[tab] ?? Settings;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab);
                setError("");
                setSuccess("");
              }}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? "text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
              style={
                activeTab === tab
                  ? { backgroundColor: "#000345" }
                  : undefined
              }
            >
              <Icon className="h-4 w-4" />
              {tab}
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {tabSections.map((section) => (
          <Card
            key={section.label}
            className={tabSections.length === 1 ? "md:col-span-2" : ""}
          >
            <CardContent className="p-4">
              <h3
                className="mb-4 text-sm font-semibold uppercase tracking-wider"
                style={{ color: "#FF0099" }}
              >
                {section.label}
              </h3>
              <div className="space-y-4">
                {section.keys.map((key) => (
                  <div key={key}>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      {KEY_LABELS[key] ?? key}
                    </label>
                    <AccountSelector
                      accounts={accounts}
                      value={mappingState[key] ?? ""}
                      onChange={(id) =>
                        setMappingState((prev) => ({
                          ...prev,
                          [key]: id,
                        }))
                      }
                      disabled={!canWrite || saving}
                      expectedNature={natureMap[key] ?? null}
                      natureLabels={natureLabels}
                    />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex justify-end">
        <Button
          onClick={save}
          disabled={saving || !canWrite}
          className="text-white"
          style={{ backgroundColor: "#000345" }}
        >
          {saving ? "Guardando…" : "Guardar parámetros contables"}
        </Button>
      </div>
    </div>
  );
}
