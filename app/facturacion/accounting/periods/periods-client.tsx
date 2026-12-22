"use client";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Search, Plus, Lock, CalendarCheck, X,
  AlertTriangle, CheckCircle2, XCircle,
} from "lucide-react";

type Period = {
  id: string;
  year: number;
  month: number;
  startDate: string;
  endDate: string;
  status: string;
  closedAt: string | null;
};

type ClosingAccount = {
  key: string;
  label: string;
  accountCode: string | null;
  accountName: string | null;
};

type Props = {
  canWrite: boolean;
  initialPeriods: Period[];
  closingAccounts: ClosingAccount[];
};

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  OPEN: { label: "Abierto", className: "bg-green-100 text-green-800" },
  CLOSED: { label: "Cerrado", className: "bg-yellow-100 text-yellow-800" },
  LOCKED: { label: "Bloqueado", className: "bg-red-100 text-red-800" },
};

const MONTH_NAMES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export function PeriodsClient({ initialPeriods, canWrite, closingAccounts }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [blockingPeriod, setBlockingPeriod] = useState<Period | null>(null);
  const [closingPeriod, setClosingPeriod] = useState<Period | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newYear, setNewYear] = useState(() => String(new Date().getFullYear()));
  const lock = useRef(false);

  const annualPeriods = initialPeriods
    .filter((p) => p.month === 0)
    .sort((a, b) => b.year - a.year);

  const monthlyPeriods = initialPeriods.filter((p) => p.month > 0);

  const filtered = search.trim()
    ? annualPeriods.filter((p) => String(p.year).includes(search.trim()))
    : annualPeriods;

  function getMonthStatus(year: number, month: number) {
    const mp = monthlyPeriods.find((p) => p.year === year && p.month === month);
    return mp ?? null;
  }

  const allClosingConfigured = closingAccounts.every((c) => c.accountCode);

  async function request(url: string, body: unknown, method = "POST") {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || data.error || "Error en la operación.");
    }
    return data;
  }

  async function createPeriod() {
    if (!canWrite || lock.current) return;
    const year = parseInt(newYear, 10);
    if (!Number.isInteger(year) || year < 1900 || year > 9999) {
      setError("Ingresa un año válido.");
      return;
    }
    const existing = annualPeriods.find((p) => p.year === year);
    if (existing) {
      setError(`Ya existe un período para el año ${year}.`);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await request("/api/accounting/periods", { year, month: 0 });
      for (let m = 1; m <= 12; m++) {
        await request("/api/accounting/periods", { year, month: m });
      }
      setSuccess(`Período ${year} creado con 12 meses.`);
      setShowNewModal(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear período.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  async function toggleMonth(year: number, month: number) {
    if (!canWrite || lock.current) return;
    const mp = getMonthStatus(year, month);

    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (mp) {
        const newStatus = mp.status === "LOCKED" ? "OPEN" : "LOCKED";
        await request(`/api/accounting/periods/${mp.id}`, { status: newStatus }, "PATCH");
      } else {
        await request("/api/accounting/periods", { year, month });
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al actualizar mes.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  async function closePeriod() {
    if (!closingPeriod || !canWrite || lock.current) return;

    if (!allClosingConfigured) {
      setError("Configura las 3 cuentas de cierre en Parámetros contables antes de cerrar.");
      setClosingPeriod(null);
      return;
    }

    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await request("/api/accounting/closing/execute", {
        year: closingPeriod.year,
      });
      setSuccess(`Período ${closingPeriod.year} cerrado correctamente.`);
      setClosingPeriod(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cerrar período.");
      setClosingPeriod(null);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <h3 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Cuentas de cierre
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {closingAccounts.map((ca) => (
              <div key={ca.key} className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">{ca.label}</p>
                {ca.accountCode ? (
                  <p className="mt-1 text-sm font-medium">
                    {ca.accountCode} — {ca.accountName}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-amber-600 font-medium">Sin configurar</p>
                )}
              </div>
            ))}
          </div>
          {!allClosingConfigured && (
            <p className="mt-3 text-xs text-amber-600 flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5" />
              Configura las cuentas de cierre en Parámetros contables antes de cerrar un período.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por año..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canWrite && (
          <Button
            className="bg-[#FF0099] text-white hover:bg-[#D90082]"
            disabled={busy}
            onClick={() => {
              setShowNewModal(true);
              setNewYear(String(new Date().getFullYear()));
              setError("");
              setSuccess("");
            }}
          >
            <Plus className="mr-1 h-4 w-4" /> Nuevo
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-medium w-16">#</th>
                <th className="px-4 py-3 text-left font-medium">Año</th>
                <th className="px-4 py-3 text-center font-medium">Estado</th>
                <th className="px-4 py-3 text-right font-medium">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    No hay períodos contables registrados.
                  </td>
                </tr>
              ) : (
                filtered.map((p, index) => {
                  const status = STATUS_LABELS[p.status] ?? { label: p.status, className: "bg-gray-100" };
                  return (
                    <tr key={p.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-2 text-muted-foreground">{index + 1}</td>
                      <td className="px-4 py-2 font-semibold">{p.year}</td>
                      <td className="px-4 py-2 text-center">
                        <span className={`rounded px-2 py-0.5 text-xs font-medium ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right">
                        {canWrite && p.status === "OPEN" && (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy}
                              onClick={() => {
                                setBlockingPeriod(p);
                                setError("");
                                setSuccess("");
                              }}
                            >
                              <Lock className="mr-1 h-3.5 w-3.5" /> Bloquear mes
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy || !allClosingConfigured}
                              onClick={() => {
                                setClosingPeriod(p);
                                setError("");
                                setSuccess("");
                              }}
                            >
                              <CalendarCheck className="mr-1 h-3.5 w-3.5" /> Cerrar período
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-sm">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">Nuevo período contable</h2>
                <Button size="sm" variant="ghost" onClick={() => setShowNewModal(false)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <label className="block space-y-1 text-sm">
                <span>Año</span>
                <Input
                  type="number"
                  min={1900}
                  max={9999}
                  value={newYear}
                  onChange={(e) => setNewYear(e.target.value)}
                  placeholder="Ej: 2026"
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Se creará el período anual con sus 12 meses.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" disabled={busy} onClick={() => setShowNewModal(false)}>
                  Cancelar
                </Button>
                <Button
                  className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                  disabled={busy || !newYear}
                  onClick={createPeriod}
                >
                  {busy ? "Creando..." : "Crear período"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {blockingPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  Bloquear meses — {blockingPeriod.year}
                </h2>
                <Button size="sm" variant="ghost" onClick={() => setBlockingPeriod(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                Bloquea o desbloquea meses individuales. Un mes bloqueado no admite nuevos asientos.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {MONTH_NAMES.map((name, i) => {
                  const month = i + 1;
                  const mp = getMonthStatus(blockingPeriod.year, month);
                  const isLocked = mp?.status === "LOCKED";
                  return (
                    <button
                      key={month}
                      disabled={busy || blockingPeriod.status !== "OPEN"}
                      className={`flex items-center gap-2 rounded-lg border p-3 text-sm transition-colors ${
                        isLocked
                          ? "border-red-200 bg-red-50 text-red-700"
                          : "border-green-200 bg-green-50 text-green-700"
                      } hover:opacity-80 disabled:opacity-50`}
                      onClick={() => toggleMonth(blockingPeriod.year, month)}
                    >
                      {isLocked ? (
                        <XCircle className="h-4 w-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setBlockingPeriod(null)}>
                  Cerrar
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {closingPeriod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-md">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">
                  Cerrar período {closingPeriod.year}
                </h2>
                <Button size="sm" variant="ghost" onClick={() => setClosingPeriod(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p className="font-medium">Esta acción es irreversible.</p>
                <ul className="mt-2 list-disc pl-4 space-y-1 text-xs">
                  <li>Se verificarán las 3 cuentas de cierre configuradas</li>
                  <li>Se verificará que no existan asientos en borrador</li>
                  <li>Se creará el asiento de cierre automáticamente</li>
                  <li>El año {closingPeriod.year} quedará cerrado</li>
                </ul>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" disabled={busy} onClick={() => setClosingPeriod(null)}>
                  Cancelar
                </Button>
                <Button
                  className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                  disabled={busy}
                  onClick={closePeriod}
                >
                  {busy ? "Cerrando..." : "Confirmar cierre"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
