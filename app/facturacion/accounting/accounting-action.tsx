"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
};

export function AccountingAction({
  title,
  endpoint,
  method = "POST",
  fields,
  initial = {},
  confirmMessage,
}: {
  title: string;
  endpoint: string;
  method?: "POST" | "PATCH";
  fields: Field[];
  initial?: Record<string, string>;
  confirmMessage?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function save() {
    if (lock.current) return;

    if (fields.some(f => f.required && !values[f.key]?.trim())) {
      setError("Completa los campos obligatorios.");
      return;
    }

    if (confirmMessage && !window.confirm(confirmMessage)) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const body = Object.fromEntries(
        fields.map(f => [
          f.key,
          f.type === "number"
            ? Number(values[f.key])
            : f.type === "boolean"
              ? values[f.key] === "true"
              : values[f.key]?.trim() || null,
        ])
      );

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.message || data.error ||
          `Error HTTP ${res.status}`
        );
      }

      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message :
        "No se pudo guardar la operación.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <>
      <Button size="sm" variant="outline"
        onClick={() => {
          setValues(initial);
          setError("");
          setOpen(true);
        }}>
        {title}
      </Button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section role="dialog" aria-modal="true"
            aria-label={title}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-background p-6 shadow-xl">
            <h2 className="mb-4 text-lg font-semibold">{title}</h2>

            {error && (
              <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <fieldset disabled={busy} className="space-y-4">
              {fields.map(f => (
                <label key={f.key} className="block space-y-1 text-sm">
                  <span>{f.label}{f.required ? " *" : ""}</span>
                  {f.options ? (
                    <select
                      className="w-full rounded-md border bg-background p-2"
                      value={values[f.key] ?? ""}
                      onChange={e => setValues(v => ({
                        ...v, [f.key]: e.target.value,
                      }))}>
                      <option value="">Seleccionar</option>
                      {f.options.map(o => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={f.type === "number" ? "number" : "text"}
                      value={values[f.key] ?? ""}
                      onChange={e => setValues(v => ({
                        ...v, [f.key]: e.target.value,
                      }))}/>
                  )}
                </label>
              ))}
            </fieldset>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" disabled={busy}
                onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button disabled={busy}
                className="bg-[#FF0099] text-white hover:bg-[#D90082]"
                onClick={save}>
                {busy ? "Guardando..." : "Confirmar"}
              </Button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
