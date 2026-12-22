"use client";

import { useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Search, Plus, Pencil, CheckCircle, XCircle } from "lucide-react";

type CostCenter = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  type: string;
  active: boolean;
  createdAt: string;
};

type Props = {
  canWrite: boolean;
  initialCenters: CostCenter[];
};

type ModalData = {
  mode: "create" | "edit";
  id?: string;
  type: "COST_CENTER" | "PROJECT";
  code: string;
  name: string;
  description: string;
  active: boolean;
};

function emptyModal(type: "COST_CENTER" | "PROJECT", nextCode: string): ModalData {
  return { mode: "create", type, code: nextCode, name: "", description: "", active: true };
}

function formatDateTime(d: string) {
  return new Date(d).toLocaleString("es-EC", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CostCentersClient({ canWrite, initialCenters }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"COST_CENTER" | "PROJECT">("COST_CENTER");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<ModalData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  const centers = useMemo(() => {
    let list = initialCenters.filter((c) => c.type === tab);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.code.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          (c.description && c.description.toLowerCase().includes(q))
      );
    }
    return list;
  }, [initialCenters, tab, search]);

  const nextCode = useMemo(() => {
    const ofType = initialCenters.filter((c) => c.type === tab);
    const nums = ofType.map((c) => parseInt(c.code, 10)).filter((n) => !isNaN(n));
    return String((nums.length ? Math.max(...nums) : 0) + 1);
  }, [initialCenters, tab]);

  const openEdit = (c: CostCenter) => {
    setModal({
      mode: "edit",
      id: c.id,
      type: c.type as "COST_CENTER" | "PROJECT",
      code: c.code,
      name: c.name,
      description: c.description ?? "",
      active: c.active,
    });
    setError("");
  };

  async function saveModal() {
    if (!modal || lock.current) return;

    if (!modal.code.trim() || !modal.name.trim()) {
      setError("Código y nombre son obligatorios.");
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      if (modal.mode === "create") {
        const res = await fetch("/api/accounting/cost-centers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: modal.code.trim(),
            name: modal.name.trim(),
            description: modal.description.trim() || undefined,
            type: modal.type,
            active: modal.active,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
      } else {
        const res = await fetch(`/api/accounting/cost-centers/${modal.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: modal.code.trim(),
            name: modal.name.trim(),
            description: modal.description.trim() || null,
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
      {/* Header: tabs + buttons */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          <button
            type="button"
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === "COST_CENTER"
                ? "bg-[#000345] text-white"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
            onClick={() => setTab("COST_CENTER")}
          >
            Costos
          </button>
          <button
            type="button"
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === "PROJECT"
                ? "bg-[#000345] text-white"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
            onClick={() => setTab("PROJECT")}
          >
            Proyectos
          </button>
        </div>
        {canWrite && (
          <div className="flex gap-2">
            <Button
              className="bg-[#FF0099] text-white hover:bg-[#D90082]"
              onClick={() => {
                setTab("COST_CENTER");
                setModal(emptyModal("COST_CENTER", nextCode));
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Nuevo costo
            </Button>
            <Button
              className="bg-[#FF0099] text-white hover:bg-[#D90082]"
              onClick={() => {
                setTab("PROJECT");
                setModal(emptyModal("PROJECT", nextCode));
              }}
            >
              <Plus className="mr-2 h-4 w-4" />
              Nuevo proyecto
            </Button>
          </div>
        )}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por código, nombre o descripción..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">#</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Código</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Nombre</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Creación</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Descripción</th>
                  <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-medium">Estado</th>
                  {canWrite && (
                    <th className="whitespace-nowrap px-3 py-3 text-right text-xs font-medium">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {centers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canWrite ? 7 : 6}
                      className="px-3 py-8 text-center text-muted-foreground"
                    >
                      {search
                        ? "No se encontraron registros con los filtros actuales."
                        : tab === "COST_CENTER"
                          ? "No hay centros de costo configurados."
                          : "No hay proyectos configurados."}
                    </td>
                  </tr>
                ) : (
                  centers.map((c, i) => (
                    <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                        {i + 1}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{c.code}</td>
                      <td className="max-w-[200px] truncate px-3 py-2 text-xs" title={c.name}>
                        {c.name}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs">
                        {formatDateTime(c.createdAt)}
                      </td>
                      <td
                        className="max-w-[200px] truncate px-3 py-2 text-xs text-muted-foreground"
                        title={c.description ?? ""}
                      >
                        {c.description || "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        {c.active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-semibold text-green-800">
                            <CheckCircle className="h-3 w-3" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                            <XCircle className="h-3 w-3" />
                            Inactivo
                          </span>
                        )}
                      </td>
                      {canWrite && (
                        <td className="whitespace-nowrap px-3 py-2 text-right">
                          <button
                            type="button"
                            className="rounded-md p-1 hover:bg-muted/50"
                            onClick={() => openEdit(c)}
                            title="Editar"
                          >
                            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        {centers.length} {tab === "COST_CENTER" ? "centro" : "proyecto"}
        {centers.length !== 1 ? "s" : ""}
      </p>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label={
              modal.mode === "create"
                ? modal.type === "COST_CENTER"
                  ? "Nuevo centro de costo"
                  : "Nuevo proyecto"
                : "Editar"
            }
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-background p-6 shadow-xl"
          >
            <h2 className="mb-4 text-lg font-semibold">
              {modal.mode === "create"
                ? modal.type === "COST_CENTER"
                  ? "Nuevo centro de costo"
                  : "Nuevo proyecto"
                : modal.type === "COST_CENTER"
                  ? "Editar centro de costo"
                  : "Editar proyecto"}
            </h2>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <fieldset disabled={busy} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Código *</span>
                  <Input
                    value={modal.code}
                    onChange={(e) => setModal({ ...modal, code: e.target.value })}
                    placeholder="Ej: 001"
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">Nombre *</span>
                  <Input
                    value={modal.name}
                    onChange={(e) => setModal({ ...modal, name: e.target.value })}
                    placeholder="Nombre"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-sm">
                <span className="font-medium">Descripción</span>
                <Input
                  value={modal.description}
                  onChange={(e) => setModal({ ...modal, description: e.target.value })}
                  placeholder="Descripción opcional"
                />
              </label>

              <label className="block space-y-1 text-sm">
                <span className="font-medium">Estado</span>
                <select
                  className="w-full rounded-md border bg-background p-2"
                  value={modal.active ? "true" : "false"}
                  onChange={(e) => setModal({ ...modal, active: e.target.value === "true" })}
                >
                  <option value="true">Activo</option>
                  <option value="false">Inactivo</option>
                </select>
              </label>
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
                {busy
                  ? "Guardando..."
                  : modal.mode === "create"
                    ? "Crear"
                    : "Guardar cambios"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
