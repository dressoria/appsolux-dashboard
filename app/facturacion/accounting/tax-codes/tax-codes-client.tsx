"use client";

import { useState, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Search,
  Plus,
  Settings,
  CheckCircle,
  XCircle,
  Pencil,
  ToggleLeft,
  ToggleRight,
  ChevronDown,
} from "lucide-react";

type AccountRef = { id: string; code: string; name: string } | null;

type AccountMapping = {
  assetAccount: AccountRef;
  liabilityAccount: AccountRef;
  expenseAccount: AccountRef;
};

type TaxCode = {
  id: string;
  tenantId: string | null;
  taxType: "RENTA" | "IVA";
  code: string;
  description: string;
  percentage: string;
  isActive: boolean;
  validFrom: string;
  validTo: string | null;
  origin: string;
  accountMappings: AccountMapping[];
};

type AccountOption = {
  id: string;
  code: string;
  name: string;
  rootType: string;
};

type Props = {
  canWrite: boolean;
  initialCodes: TaxCode[];
  accounts: AccountOption[];
};

function AccountSelector({
  label,
  value,
  onChange,
  accounts,
  filterPrefix,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  accounts: AccountOption[];
  filterPrefix: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const byPrefix = accounts.filter((a) => a.code.startsWith(filterPrefix));
    if (!search.trim()) return byPrefix.slice(0, 50);
    const q = search.toLowerCase();
    return byPrefix
      .filter((a) => a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
      .slice(0, 50);
  }, [accounts, filterPrefix, search]);

  const selected = accounts.find((a) => a.id === value);

  return (
    <div className="relative" ref={ref}>
      <label className="mb-1 block text-sm font-medium">{label}</label>
      <button
        type="button"
        className="flex w-full items-center justify-between rounded-md border bg-background px-3 py-2 text-left text-sm"
        onClick={() => {
          setOpen(!open);
          setSearch("");
        }}
      >
        <span className={selected ? "" : "text-muted-foreground"}>
          {selected ? `${selected.code} — ${selected.name}` : "Seleccionar cuenta"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-hidden rounded-md border bg-background shadow-lg">
          <div className="border-b p-2">
            <Input
              placeholder="Buscar cuenta..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 text-sm"
              autoFocus
            />
          </div>
          <div className="max-h-48 overflow-y-auto">
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm text-muted-foreground hover:bg-muted/50"
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              Sin asignar
            </button>
            {filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`w-full px-3 py-2 text-left text-sm hover:bg-muted/50 ${
                  a.id === value ? "bg-muted font-medium" : ""
                }`}
                onClick={() => {
                  onChange(a.id);
                  setOpen(false);
                }}
              >
                <span className="font-mono text-xs">{a.code}</span>{" "}
                <span className="text-xs">{a.name}</span>
              </button>
            ))}
            {filtered.length === 0 && (
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">
                Sin resultados
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ActionMenu({
  code,
  onEdit,
  onToggle,
}: {
  code: TaxCode;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="rounded-md p-1 hover:bg-muted/50"
        onClick={() => setOpen(!open)}
        aria-label="Acciones"
      >
        <Settings className="h-4 w-4 text-muted-foreground" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-1 w-48 rounded-md border bg-background py-1 shadow-lg">
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50"
              onClick={() => {
                setOpen(false);
                onToggle();
              }}
            >
              {code.isActive ? (
                <>
                  <ToggleLeft className="h-3.5 w-3.5" />
                  Desactivar
                </>
              ) : (
                <>
                  <ToggleRight className="h-3.5 w-3.5" />
                  Activar
                </>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

type ModalData = {
  mode: "create" | "edit";
  id?: string;
  taxType: "RENTA" | "IVA";
  code: string;
  description: string;
  percentage: string;
  isActive: boolean;
  validFrom: string;
  validTo: string;
  assetAccountId: string;
  liabilityAccountId: string;
  expenseAccountId: string;
  isCustom: boolean;
};

function emptyModal(taxType: "RENTA" | "IVA"): ModalData {
  return {
    mode: "create",
    taxType,
    code: "",
    description: "",
    percentage: "",
    isActive: true,
    validFrom: new Date().toISOString().slice(0, 10),
    validTo: "",
    assetAccountId: "",
    liabilityAccountId: "",
    expenseAccountId: "",
    isCustom: true,
  };
}

function formatDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("es-EC", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatPct(p: string) {
  const n = Number(p);
  return isNaN(n) ? p : `${n}%`;
}

export function TaxCodesClient({ canWrite, initialCodes, accounts }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"RENTA" | "IVA">("RENTA");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [modal, setModal] = useState<ModalData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  const codes = useMemo(() => {
    let filtered = initialCodes.filter((c) => c.taxType === tab);

    if (statusFilter === "active") filtered = filtered.filter((c) => c.isActive);
    else if (statusFilter === "inactive") filtered = filtered.filter((c) => !c.isActive);

    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          String(c.percentage).includes(q)
      );
    }

    return filtered;
  }, [initialCodes, tab, search, statusFilter]);

  const handleToggle = useCallback(
    async (code: TaxCode) => {
      try {
        const res = await fetch("/api/accounting/tax-codes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: code.id, action: "toggle" }),
        });
        if (!res.ok) {
          const data = await res.json();
          alert(data.error || "Error al cambiar estado.");
          return;
        }
        router.refresh();
      } catch {
        alert("Error de conexión.");
      }
    },
    [router]
  );

  const openEdit = useCallback(
    (c: TaxCode) => {
      const mapping = c.accountMappings?.[0];
      setModal({
        mode: "edit",
        id: c.id,
        taxType: c.taxType,
        code: c.code,
        description: c.description,
        percentage: String(Number(c.percentage)),
        isActive: c.isActive,
        validFrom: c.validFrom ? new Date(c.validFrom).toISOString().slice(0, 10) : "",
        validTo: c.validTo ? new Date(c.validTo).toISOString().slice(0, 10) : "",
        assetAccountId: mapping?.assetAccount?.id ?? "",
        liabilityAccountId: mapping?.liabilityAccount?.id ?? "",
        expenseAccountId: mapping?.expenseAccount?.id ?? "",
        isCustom: c.tenantId !== null,
      });
      setError("");
    },
    []
  );

  async function saveModal() {
    if (!modal || lock.current) return;

    if (modal.mode === "create") {
      if (!modal.code.trim() || !modal.description.trim() || !modal.percentage) {
        setError("Código, descripción y porcentaje son obligatorios.");
        return;
      }
    }

    const pct = Number(modal.percentage);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      setError("El porcentaje debe estar entre 0 y 100.");
      return;
    }

    if (modal.validTo && modal.validFrom && new Date(modal.validTo) <= new Date(modal.validFrom)) {
      setError("La fecha de fin debe ser posterior a la de inicio.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      if (modal.mode === "create") {
        const res = await fetch("/api/accounting/tax-codes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            taxType: modal.taxType,
            code: modal.code.trim(),
            description: modal.description.trim(),
            percentage: pct,
            isActive: modal.isActive,
            validFrom: modal.validFrom || undefined,
            validTo: modal.validTo || undefined,
            assetAccountId: modal.assetAccountId || undefined,
            liabilityAccountId: modal.liabilityAccountId || undefined,
            expenseAccountId: modal.expenseAccountId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
      } else {
        const payload: Record<string, unknown> = {
          id: modal.id,
          assetAccountId: modal.assetAccountId || null,
          liabilityAccountId: modal.liabilityAccountId || null,
          expenseAccountId: modal.expenseAccountId || null,
        };
        if (modal.isCustom) {
          payload.description = modal.description.trim();
          payload.percentage = pct;
          payload.validFrom = modal.validFrom || undefined;
          payload.validTo = modal.validTo || undefined;
        }
        payload.isActive = modal.isActive;

        const res = await fetch("/api/accounting/tax-codes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
      }

      setModal(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const accountName = (mapping: AccountMapping | undefined, type: "asset" | "liability" | "expense") => {
    if (!mapping) return "—";
    const acc =
      type === "asset"
        ? mapping.assetAccount
        : type === "liability"
          ? mapping.liabilityAccount
          : mapping.expenseAccount;
    if (!acc) return "—";
    return `${acc.code} ${acc.name}`;
  };

  return (
    <div className="space-y-4">
      {/* Header with button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {(["RENTA", "IVA"] as const).map((t) => (
            <button
              key={t}
              type="button"
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                tab === t
                  ? "bg-[#000345] text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
              onClick={() => setTab(t)}
            >
              {t === "RENTA" ? "Renta" : "IVA"}
            </button>
          ))}
        </div>
        {canWrite && (
          <Button
            className="bg-[#FF0099] text-white hover:bg-[#D90082]"
            onClick={() => setModal(emptyModal(tab))}
          >
            <Plus className="mr-2 h-4 w-4" />
            Nuevo código
          </Button>
        )}
      </div>

      {/* Search + Status filter */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por código, nombre o porcentaje..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-1">
          {([
            ["all", "Todos"],
            ["active", "Activos"],
            ["inactive", "Inactivos"],
          ] as const).map(([v, label]) => (
            <button
              key={v}
              type="button"
              className={`rounded-md px-3 py-2 text-sm transition-colors ${
                statusFilter === v
                  ? "bg-[#000345] text-white"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
              onClick={() => setStatusFilter(v)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Tipo</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Código SRI</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Descripción</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right text-xs font-medium">%</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Estado</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Vigente desde</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Vigente hasta</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Origen</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cuenta activo</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cuenta pasivo</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cuenta gasto</th>
                  {canWrite && (
                    <th className="whitespace-nowrap px-3 py-3 text-right text-xs font-medium">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {codes.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canWrite ? 12 : 11}
                      className="px-3 py-8 text-center text-muted-foreground"
                    >
                      {search || statusFilter !== "all"
                        ? "No se encontraron códigos con los filtros actuales."
                        : "No hay códigos de retención configurados."}
                    </td>
                  </tr>
                ) : (
                  codes.map((c) => {
                    const mapping = c.accountMappings?.[0];
                    return (
                      <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="whitespace-nowrap px-3 py-2 text-xs">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              c.taxType === "RENTA"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-purple-100 text-purple-800"
                            }`}
                          >
                            {c.taxType}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{c.code}</td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-xs" title={c.description}>
                          {c.description}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs">
                          {formatPct(c.percentage)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">
                          {c.isActive ? (
                            <span className="inline-flex items-center gap-1 text-green-700">
                              <CheckCircle className="h-3.5 w-3.5" />
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-500">
                              <XCircle className="h-3.5 w-3.5" />
                              Inactivo
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">{formatDate(c.validFrom)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">{formatDate(c.validTo)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] ${
                              c.origin === "CUSTOM"
                                ? "bg-[#FF0099]/10 text-[#FF0099]"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {c.origin === "CUSTOM" ? "Personalizado" : "General"}
                          </span>
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={accountName(mapping, "asset")}>
                          {accountName(mapping, "asset")}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={accountName(mapping, "liability")}>
                          {accountName(mapping, "liability")}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={accountName(mapping, "expense")}>
                          {accountName(mapping, "expense")}
                        </td>
                        {canWrite && (
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <ActionMenu
                              code={c}
                              onEdit={() => openEdit(c)}
                              onToggle={() => handleToggle(c)}
                            />
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        {codes.length} código{codes.length !== 1 ? "s" : ""} de retención
        {statusFilter !== "all" ? ` (${statusFilter === "active" ? "activos" : "inactivos"})` : ""}
      </p>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={modal.mode === "create" ? "Nuevo código de retención" : "Editar código de retención"}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
          >
            <h2 className="mb-4 text-lg font-semibold">
              {modal.mode === "create" ? "Nuevo código de retención" : "Editar código de retención"}
            </h2>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <fieldset disabled={busy} className="space-y-4">
              {/* Row 1: Type + Code + Percentage */}
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Tipo *</span>
                  <select
                    className="w-full rounded-md border bg-background p-2"
                    value={modal.taxType}
                    disabled={modal.mode === "edit"}
                    onChange={(e) =>
                      setModal({ ...modal, taxType: e.target.value as "RENTA" | "IVA" })
                    }
                  >
                    <option value="RENTA">Renta</option>
                    <option value="IVA">IVA</option>
                  </select>
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Código SRI *</span>
                  <Input
                    value={modal.code}
                    disabled={modal.mode === "edit" && !modal.isCustom}
                    onChange={(e) => setModal({ ...modal, code: e.target.value })}
                    placeholder="Ej: 303"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Porcentaje *</span>
                  <Input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={modal.percentage}
                    disabled={modal.mode === "edit" && !modal.isCustom}
                    onChange={(e) => setModal({ ...modal, percentage: e.target.value })}
                    placeholder="0.00"
                  />
                </label>
              </div>

              {/* Row 2: Description */}
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Descripción *</span>
                <Input
                  value={modal.description}
                  disabled={modal.mode === "edit" && !modal.isCustom}
                  onChange={(e) => setModal({ ...modal, description: e.target.value })}
                  placeholder="Nombre del código de retención"
                />
              </label>

              {/* Row 3: Dates + Status */}
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Vigente desde</span>
                  <Input
                    type="date"
                    value={modal.validFrom}
                    disabled={modal.mode === "edit" && !modal.isCustom}
                    onChange={(e) => setModal({ ...modal, validFrom: e.target.value })}
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Vigente hasta</span>
                  <Input
                    type="date"
                    value={modal.validTo}
                    disabled={modal.mode === "edit" && !modal.isCustom}
                    onChange={(e) => setModal({ ...modal, validTo: e.target.value })}
                  />
                </label>
                <label className="flex items-end gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={modal.isActive}
                    onChange={(e) => setModal({ ...modal, isActive: e.target.checked })}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span className="font-medium">Activo</span>
                </label>
              </div>

              {/* Accounts section */}
              <div className="mt-2 rounded-lg border p-4">
                <h3 className="mb-3 text-sm font-semibold text-[#000345]">Cuentas contables</h3>
                <div className="grid gap-4 sm:grid-cols-3">
                  <AccountSelector
                    label="Cuenta de activo"
                    value={modal.assetAccountId}
                    onChange={(id) => setModal({ ...modal, assetAccountId: id })}
                    accounts={accounts}
                    filterPrefix="1"
                  />
                  <AccountSelector
                    label="Cuenta de pasivo"
                    value={modal.liabilityAccountId}
                    onChange={(id) => setModal({ ...modal, liabilityAccountId: id })}
                    accounts={accounts}
                    filterPrefix="2"
                  />
                  <AccountSelector
                    label="Cuenta de gasto"
                    value={modal.expenseAccountId}
                    onChange={(id) => setModal({ ...modal, expenseAccountId: id })}
                    accounts={accounts}
                    filterPrefix="5"
                  />
                </div>
              </div>

              {modal.mode === "edit" && !modal.isCustom && (
                <p className="text-xs text-muted-foreground">
                  Los campos del código general solo pueden editarse en códigos personalizados.
                  Puedes cambiar el estado y las cuentas contables.
                </p>
              )}
            </fieldset>

            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setModal(null);
                  setError("");
                }}
              >
                Cancelar
              </Button>
              <Button
                disabled={busy}
                className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                onClick={saveModal}
              >
                {busy ? "Guardando..." : modal.mode === "create" ? "Crear código" : "Guardar cambios"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
