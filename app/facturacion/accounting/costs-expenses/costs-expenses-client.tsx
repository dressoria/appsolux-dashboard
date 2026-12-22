"use client";

import { useState, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Search,
  Plus,
  Pencil,
  ToggleLeft,
  ToggleRight,
  ChevronDown,
  CheckCircle,
  XCircle,
  Clock,
} from "lucide-react";

type AccountRef = { id: string; code: string; name: string } | null;

type Concept = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  createdAt: string;
  costAccount: AccountRef;
  expenseAccount: AccountRef;
};

type AccountOption = {
  id: string;
  code: string;
  name: string;
  rootType: string;
};

type Props = {
  canWrite: boolean;
  initialConcepts: Concept[];
  accounts: AccountOption[];
};

function deriveStatus(c: Concept): "active" | "pending" | "inactive" {
  if (!c.active) return "inactive";
  if (!c.costAccount && !c.expenseAccount) return "pending";
  return "active";
}

const STATUS_LABELS = {
  active: "Activo",
  pending: "Pendiente",
  inactive: "Inactivo",
} as const;

function StatusBadge({ status }: { status: "active" | "pending" | "inactive" }) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-800">
        <CheckCircle className="h-3 w-3" />
        Activo
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2 py-0.5 text-[10px] font-semibold text-yellow-800">
        <Clock className="h-3 w-3" />
        Pendiente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
      <XCircle className="h-3 w-3" />
      Inactivo
    </span>
  );
}

function AccountSelector({
  label,
  value,
  onChange,
  accounts,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  accounts: AccountOption[];
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const byType = accounts.filter((a) => a.code.startsWith("5"));
    if (!search.trim()) return byType.slice(0, 50);
    const q = search.toLowerCase();
    return byType
      .filter((a) => a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q))
      .slice(0, 50);
  }, [accounts, search]);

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
          {selected ? `${selected.code} — ${selected.name}` : "Sin asignar"}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="absolute z-50 mt-1 max-h-60 w-full overflow-hidden rounded-md border bg-background shadow-lg">
          <div className="border-b p-2">
            <Input
              placeholder="Buscar cuenta 5.x..."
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
              <p className="px-3 py-4 text-center text-xs text-muted-foreground">Sin resultados</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

type ModalData = {
  mode: "create" | "edit";
  id?: string;
  code: string;
  name: string;
  costAccountId: string;
  expenseAccountId: string;
  active: boolean;
};

function emptyModal(nextCode: string): ModalData {
  return {
    mode: "create",
    code: nextCode,
    name: "",
    costAccountId: "",
    expenseAccountId: "",
    active: true,
  };
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString("es-EC", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function CostsExpensesClient({ canWrite, initialConcepts, accounts }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending" | "inactive">("all");
  const [modal, setModal] = useState<ModalData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  const nextCode = useMemo(() => {
    const nums = initialConcepts
      .map((c) => parseInt(c.code, 10))
      .filter((n) => !isNaN(n));
    return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
  }, [initialConcepts]);

  const filtered = useMemo(() => {
    let list = initialConcepts;

    if (statusFilter !== "all") {
      list = list.filter((c) => deriveStatus(c) === statusFilter);
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.costAccount?.code.toLowerCase().includes(q) ||
          c.expenseAccount?.code.toLowerCase().includes(q) ||
          c.costAccount?.name.toLowerCase().includes(q) ||
          c.expenseAccount?.name.toLowerCase().includes(q)
      );
    }

    return list;
  }, [initialConcepts, search, statusFilter]);

  const handleToggle = useCallback(
    async (c: Concept) => {
      try {
        const res = await fetch(`/api/accounting/concepts/${c.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ active: !c.active }),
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

  const openEdit = useCallback((c: Concept) => {
    setModal({
      mode: "edit",
      id: c.id,
      code: c.code,
      name: c.name,
      costAccountId: c.costAccount?.id ?? "",
      expenseAccountId: c.expenseAccount?.id ?? "",
      active: c.active,
    });
    setError("");
  }, []);

  async function saveModal() {
    if (!modal || lock.current) return;

    if (!modal.name.trim()) {
      setError("El nombre es obligatorio.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      if (modal.mode === "create") {
        const res = await fetch("/api/accounting/concepts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: modal.code.trim(),
            name: modal.name.trim(),
            costAccountId: modal.costAccountId || undefined,
            expenseAccountId: modal.expenseAccountId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
      } else {
        const res = await fetch(`/api/accounting/concepts/${modal.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: modal.name.trim(),
            costAccountId: modal.costAccountId || null,
            expenseAccountId: modal.expenseAccountId || null,
            active: modal.active,
          }),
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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre, código de costo o gasto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        {canWrite && (
          <Button
            className="shrink-0 bg-[#FF0099] text-white hover:bg-[#D90082]"
            onClick={() => setModal(emptyModal(nextCode))}
          >
            <Plus className="mr-2 h-4 w-4" />
            Nuevo
          </Button>
        )}
      </div>

      {/* Status filter */}
      <div className="flex gap-1">
        {(
          [
            ["all", "Todos"],
            ["active", "Activos"],
            ["pending", "Pendientes"],
            ["inactive", "Inactivos"],
          ] as const
        ).map(([v, label]) => (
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

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">#</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Nombre</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cód. costo</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cuenta de costo</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cód. gasto</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Cuenta de gasto</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Fecha</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Estado</th>
                  {canWrite && (
                    <th className="whitespace-nowrap px-3 py-3 text-right text-xs font-medium">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canWrite ? 9 : 8}
                      className="px-3 py-8 text-center text-muted-foreground"
                    >
                      {search || statusFilter !== "all"
                        ? "No se encontraron conceptos con los filtros actuales."
                        : "No hay conceptos de costos y gastos configurados."}
                    </td>
                  </tr>
                ) : (
                  filtered.map((c) => {
                    const status = deriveStatus(c);
                    return (
                      <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{c.code}</td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-xs" title={c.name}>
                          {c.name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                          {c.costAccount?.code ?? "—"}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={c.costAccount?.name ?? ""}>
                          {c.costAccount?.name ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                          {c.expenseAccount?.code ?? "—"}
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-xs" title={c.expenseAccount?.name ?? ""}>
                          {c.expenseAccount?.name ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs">{formatDate(c.createdAt)}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <StatusBadge status={status} />
                        </td>
                        {canWrite && (
                          <td className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                className="rounded-md p-1 hover:bg-muted/50"
                                onClick={() => openEdit(c)}
                                title="Editar"
                              >
                                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                              </button>
                              <button
                                type="button"
                                className="rounded-md p-1 hover:bg-muted/50"
                                onClick={() => handleToggle(c)}
                                title={c.active ? "Desactivar" : "Activar"}
                              >
                                {c.active ? (
                                  <ToggleLeft className="h-3.5 w-3.5 text-muted-foreground" />
                                ) : (
                                  <ToggleRight className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                              </button>
                            </div>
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
        {filtered.length} concepto{filtered.length !== 1 ? "s" : ""}
        {statusFilter !== "all" ? ` (${STATUS_LABELS[statusFilter].toLowerCase()})` : ""}
      </p>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={modal.mode === "create" ? "Nuevo concepto" : "Editar concepto"}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
          >
            <h2 className="mb-4 text-lg font-semibold">
              {modal.mode === "create" ? "Nuevo concepto de costo/gasto" : "Editar concepto"}
            </h2>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <fieldset disabled={busy} className="space-y-4">
              <label className="block space-y-1 text-sm">
                <span className="font-medium">Nombre *</span>
                <Input
                  value={modal.name}
                  onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  placeholder="Nombre del concepto"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <AccountSelector
                  label="Cuenta de costo (opcional)"
                  value={modal.costAccountId}
                  onChange={(id) => setModal({ ...modal, costAccountId: id })}
                  accounts={accounts}
                />
                <AccountSelector
                  label="Cuenta de gasto (opcional)"
                  value={modal.expenseAccountId}
                  onChange={(id) => setModal({ ...modal, expenseAccountId: id })}
                  accounts={accounts}
                />
              </div>

              {modal.mode === "edit" && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={modal.active}
                    onChange={(e) => setModal({ ...modal, active: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span className="font-medium">Activo</span>
                </label>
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
                {busy ? "Guardando..." : modal.mode === "create" ? "Crear" : "Guardar cambios"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
