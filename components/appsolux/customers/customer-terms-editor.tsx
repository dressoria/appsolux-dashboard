"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
type Terms = { customerType: string | null; dispatchWithoutAdvance: boolean; prepaymentRequired: boolean; commercialBlocked: boolean; creditTermsDays: number | null; creditLimit: string | null };
export function CustomerTermsEditor({ customerId, initial }: { customerId: string; initial: Terms }) {
  const [form, setForm] = useState(initial), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  return <section className="mt-6 space-y-4 rounded-xl border bg-card p-6"><h2 className="text-lg font-semibold">Condiciones comerciales</h2><p className="text-sm text-muted-foreground">Solo administración puede autorizar despacho sin anticipo. La existencia de un cliente no autoriza crédito. Las integraciones de ventas consultan estas condiciones y no pueden modificarlas.</p>
    <p className="text-sm">Clasificación actual: {initial.customerType ?? "Sin clasificación"}. Se administra en los datos del cliente mediante el tipo existente.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.dispatchWithoutAdvance} onChange={e => setForm({ ...form, dispatchWithoutAdvance: e.target.checked, prepaymentRequired: !e.target.checked })} />Autorizar despacho sin anticipo</label>
    <p className="text-sm">{form.prepaymentRequired ? "Requiere pago anticipado antes del despacho." : "Despacho sin anticipo autorizado por administración."}</p>
    <label className="block text-sm">Plazo de crédito (días)<Input aria-label="Plazo de crédito" type="number" min="0" max="3650" value={form.creditTermsDays ?? ""} onChange={e => setForm({ ...form, creditTermsDays: e.target.value === "" ? null : Number(e.target.value) })} /></label>
    <label className="block text-sm">Límite de crédito<Input aria-label="Límite de crédito" type="number" min="0" step="0.01" value={form.creditLimit ?? ""} onChange={e => setForm({ ...form, creditLimit: e.target.value || null })} /></label>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.commercialBlocked} onChange={e => setForm({ ...form, commercialBlocked: e.target.checked })} />Bloquear operaciones comerciales</label>
    <Button disabled={busy} onClick={async () => { setBusy(true); setMessage(""); try { const res = await fetch(`/api/basic/customers/${customerId}/commercial-terms`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) }); const data = await res.json(); setMessage(res.ok ? "Condiciones guardadas." : data.message); } catch { setMessage("No se pudo conectar con el servidor."); } finally { setBusy(false); } }}>Guardar condiciones</Button>{message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
