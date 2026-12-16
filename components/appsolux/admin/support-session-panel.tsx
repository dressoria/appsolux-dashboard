"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Shield, X, Loader2 } from "lucide-react";

const SCOPE_OPTIONS = [
  { value: "products", label: "Productos" },
  { value: "inventory", label: "Inventario" },
  { value: "customers", label: "Clientes" },
  { value: "suppliers", label: "Proveedores" },
  { value: "warehouses", label: "Bodegas" },
  { value: "configuration", label: "Configuración" },
  { value: "troubleshooting", label: "Resolución de incidencias" },
] as const;

const DURATION_OPTIONS = [
  { value: 30, label: "30 min" },
  { value: 60, label: "1 hora" },
  { value: 120, label: "2 horas" },
  { value: 240, label: "4 horas" },
  { value: 480, label: "8 horas" },
];

type SupportSessionPanelProps = {
  tenantId: string;
  tenantName: string;
  onSessionStarted: (session: {
    id: string;
    tenantId: string;
    tenantName: string;
    expiresAt: string;
  }) => void;
  onCancel: () => void;
};

export function SupportSessionPanel({
  tenantId,
  tenantName,
  onSessionStarted,
  onCancel,
}: SupportSessionPanelProps) {
  const [reason, setReason] = useState("");
  const [authRef, setAuthRef] = useState("");
  const [scope, setScope] = useState<string[]>(["troubleshooting"]);
  const [duration, setDuration] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggleScope(value: string) {
    setScope((prev) =>
      prev.includes(value)
        ? prev.filter((s) => s !== value)
        : [...prev, value],
    );
  }

  function handleSubmit() {
    setError(null);

    if (reason.trim().length < 10) {
      setError("El motivo debe tener al menos 10 caracteres.");
      return;
    }
    if (authRef.trim().length < 5) { setError("Registra la autorización documentada del cliente."); return; }
    if (scope.length === 0) {
      setError("Seleccione al menos un alcance.");
      return;
    }

    startTransition(async () => {
      try {
        const res = await fetch("/api/admin/support-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId,
            reason: reason.trim(),
            authorizationRef: authRef.trim() || undefined,
            scope,
            durationMinutes: duration,
          }),
        });

        const data = await res.json();

        if (!res.ok || !data.ok) {
          setError(data.message ?? "Error al iniciar sesión de soporte.");
          return;
        }

        onSessionStarted(data.session);
      } catch {
        setError("Error de conexión al iniciar sesión de soporte.");
      }
    });
  }

  return (
    <div className="mt-4 rounded-lg border-2 border-amber-300 bg-amber-50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-amber-600" />
          <span className="font-semibold text-amber-900">
            Acceder como soporte — {tenantName}
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="rounded p-1 text-amber-600 hover:bg-amber-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <Label className="text-sm font-medium text-amber-900">
            Motivo del acceso *
          </Label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe el motivo del acceso (mín. 10 caracteres)..."
            className="mt-1 border-amber-200 bg-white"
          />
        </div>

        <div>
          <Label className="text-sm font-medium text-amber-900">
            Referencia de autorización
          </Label>
          <Input
            value={authRef}
            onChange={(e) => setAuthRef(e.target.value)}
            placeholder="Ticket, caso de soporte, referencia interna..."
            className="mt-1 border-amber-200 bg-white"
          />
        </div>

        <div>
          <Label className="text-sm font-medium text-amber-900">
            Alcance de operaciones *
          </Label>
          <div className="mt-1 flex flex-wrap gap-2">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleScope(opt.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  scope.includes(opt.value)
                    ? "border-amber-500 bg-amber-200 text-amber-900"
                    : "border-amber-200 bg-white text-amber-700 hover:bg-amber-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-sm font-medium text-amber-900">
            Duración
          </Label>
          <div className="mt-1 flex flex-wrap gap-2">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDuration(opt.value)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  duration === opt.value
                    ? "border-amber-500 bg-amber-200 text-amber-900"
                    : "border-amber-200 bg-white text-amber-700 hover:bg-amber-100"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-sm font-medium text-red-600">{error}</p>
        )}

        <div className="flex gap-2 pt-1">
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isPending}
            className="bg-amber-600 text-white hover:bg-amber-700"
          >
            {isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Shield className="mr-1.5 h-4 w-4" />
            )}
            Iniciar sesión de soporte
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isPending}
            className="border-amber-300 text-amber-800 hover:bg-amber-100"
          >
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
}
