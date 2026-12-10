"use client";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useFinancialRequest } from "@/lib/client/financial-request";
import { DataTable, Notice, fieldClass, moneyLabel, dateLabel, value, type Options, type Row } from "./ui";

export function PortfolioOperations({ options }: { options: Options }) {
  const request = useFinancialRequest();
  const [page, setPage] = useState(1);
  const [type, setType] = useState("CUSTOMER"), [partyId, setPartyId] = useState("");
  const [statement, setStatement] = useState<Row | null>(null), [selected, setSelected] = useState<{ kind: "payment" | "advance"; row: Row } | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const parties = type === "CUSTOMER" ? options.customers : options.suppliers;
  const documents = (statement?.documents ?? []) as Row[], payments = (statement?.payments ?? []) as Row[], applications = (statement?.advanceApplications ?? []) as Row[];
  async function load(nextPage = page) {
    if (!partyId) throw new Error("Seleccione un tercero.");
    const response = await fetch(`/api/treasury/statements/${type === "CUSTOMER" ? "customers" : "suppliers"}/${encodeURIComponent(partyId)}?pageSize=100&page=${nextPage}`);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "No se pudo consultar el estado de cuenta.");
    setStatement(result); setPage(nextPage);
  }
  async function run(operation: () => Promise<void>) {
    setBusy(true); setError(""); setMessage("");
    try { await operation(); } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo completar la operación."); }
    finally { setBusy(false); }
  }
  async function post(path: string, input: Row) {
    const response = await request(`/api/treasury/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "No se pudo guardar.");
    setMessage("Operación registrada. El historial anterior se conserva."); setSelected(null); await load();
  }
  function batch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const allocations = documents.map((row) => ({ obligationId: row.id, amount: String(form.get(`allocation:${row.id}`) ?? "0") })).filter((row) => Number(row.amount) > 0);
    void run(() => post("obligations/batch", { type: type === "CUSTOMER" ? "RECEIVABLE" : "PAYABLE", partyId, allocations,
      amount: form.get("amount"), method: form.get("method"), accountId: form.get("accountId"), reference: form.get("reference"), excessAsAdvance: form.get("excess") === "on" }));
  }
  function reverse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return; const form = new FormData(event.currentTarget);
    const path = selected.kind === "payment" ? `obligations/payments/${selected.row.id}/reverse` : `advances/applications/${selected.row.id}/reverse`;
    void run(() => post(path, { accountId: form.get("accountId"), method: form.get("method"), reference: form.get("reference"), evidence: form.get("evidence"), reason: form.get("reason"), date: form.get("date") ? `${form.get("date")}-05:00` : undefined }));
  }
  const accountOptions = options.accounts.filter((a) => ["BANK", "CASH", "CARD"].includes(value(a, "type")));
  return <details className="rounded-xl border bg-background p-4">
    <summary className="cursor-pointer font-semibold text-[#000345]">Estado de cuenta, aplicación múltiple y devoluciones</summary>
    <div className="mt-4 space-y-4">
      {error && <Notice error>{error}</Notice>}{message && <Notice>{message}</Notice>}
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => load(1)); }}>
        <label>Tipo<select className={fieldClass} value={type} onChange={(e) => { setType(e.target.value); setPartyId(""); setStatement(null); setSelected(null); }}><option value="CUSTOMER">Cliente</option><option value="SUPPLIER">Proveedor</option></select></label>
        <label>Tercero<select aria-label="Tercero" required className={fieldClass} value={partyId} onChange={(e) => { setPartyId(e.target.value); setStatement(null); setSelected(null); }}><option value="">Seleccione</option>{parties.map((p) => <option key={value(p,"id")} value={value(p,"id")}>{value(p,"name")}</option>)}</select></label>
        <Button disabled={busy}>Consultar</Button>
      </form>
      {statement && <>
        <p>Pendiente: {moneyLabel(statement.outstanding)} · Vencido: {moneyLabel(statement.overdue)} · Saldo a favor: {moneyLabel(statement.availableCredit)}</p>
        <DataTable columns={[{ label: "Documento", render: (r) => value(r,"documentNumber") || value(r,"id") }, { label: "Vence", render: (r) => dateLabel(r.dueDate) }, { label: "Saldo", render: (r) => moneyLabel(r.balance) }]} data={{ items: documents, total: (page - 1) * 100 + documents.length, page, pageSize: 100, totalPages: Number(statement.totalPages) }} page={page} setPage={(n) => { void run(() => load(n)); }} />
        {options.canManage && <form className="space-y-3 rounded-lg border p-3" onSubmit={batch}>
          <p className="font-medium">{type === "CUSTOMER" ? "Registrar cobro" : "Registrar pago"} de varios documentos</p>
          {documents.filter((r) => r.status !== "CANCELLED" && Number(r.balance) > 0).map((r) => <label key={value(r,"id")} className="flex items-center gap-3">{value(r,"documentNumber") || value(r,"id")}<input className={fieldClass} name={`allocation:${r.id}`} type="number" step="0.01" min="0" max={value(r,"balance")} defaultValue="0" aria-label={`Aplicar a ${value(r,"documentNumber") || r.id}`} /></label>)}
          <div className="grid gap-3 sm:grid-cols-2"><label>Importe total<input className={fieldClass} name="amount" type="number" step="0.01" min="0.01" required /></label><label>Método<select name="method" className={fieldClass}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option></select></label>
          <label>Cuenta<select required name="accountId" className={fieldClass}><option value="">Seleccione</option>{accountOptions.map((a) => <option key={value(a,"id")} value={value(a,"id")}>{value(a,"name")} · {value(a,"type")}</option>)}</select></label><label>Referencia / comprobante<input className={fieldClass} name="reference" required /></label></div>
          <label className="flex gap-2"><input type="checkbox" name="excess" />Registrar explícitamente el excedente como saldo a favor</label><Button disabled={busy}>Confirmar importe y aplicaciones</Button>
        </form>}
        <DataTable columns={[{ label: "Cobro / pago", render: (r) => value(r,"reference") || value(r,"description") }, { label: "Fecha", render: (r) => dateLabel(r.date,true) }, { label: "Importe", render: (r) => moneyLabel(r.amount) }, { label: "Acción", render: (r) => options.canManage && r.sourceType === "OBLIGATION" && !r.reversal ? <Button variant="outline" onClick={() => setSelected({ kind: "payment", row: r })}>Registrar devolución realizada</Button> : "—" }]} data={{ items: payments, total: (page - 1) * 100 + payments.length, page, pageSize: 100, totalPages: page + (payments.length === 100 ? 1 : 0) }} page={page} setPage={(n) => { void run(() => load(n)); }} />
        <DataTable columns={[{ label: "Aplicación de anticipo", render: (r) => value(r,"id") }, { label: "Importe", render: (r) => moneyLabel(r.amount) }, { label: "Acción", render: (r) => options.canManage && !r.reversedAt ? <Button variant="outline" onClick={() => setSelected({ kind: "advance", row: r })}>Revertir aplicación sin mover dinero</Button> : "Reversada" }]} data={{ items: applications, total: (page - 1) * 100 + applications.length, page, pageSize: 100, totalPages: page + (applications.length === 100 ? 1 : 0) }} page={page} setPage={(n) => { void run(() => load(n)); }} />
        {selected && <form key={`${selected.kind}:${selected.row.id}`} className="space-y-3 rounded-lg border p-3" onSubmit={reverse}>
          <p>{selected.kind === "payment" ? "Registre únicamente una devolución efectivamente realizada. Se devolverá el importe completo del cobro o pago seleccionado." : "Se restablece el saldo del documento y del anticipo, sin salida ni entrada de dinero."}</p>
          <label>Motivo<input className={fieldClass} name="reason" required /></label>
          {selected.kind === "payment" && <><label>Cuenta de la devolución<select name="accountId" className={fieldClass} required>{accountOptions.filter((a) => a.type !== "CARD").map((a) => <option key={value(a,"id")} value={value(a,"id")}>{value(a,"name")}</option>)}</select></label><label>Método<select name="method" className={fieldClass}><option value="transfer">Transferencia</option><option value="cash">Efectivo</option></select></label><label>Referencia<input name="reference" className={fieldClass} required /></label><label>Evidencia<input name="evidence" className={fieldClass} required /></label><label>Fecha efectiva (Ecuador)<input name="date" type="datetime-local" step="1" className={fieldClass} required /></label></>}
          <div className="flex gap-2"><Button disabled={busy}>Confirmar</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setSelected(null)}>Volver</Button></div>
        </form>}
        <p className="text-sm text-muted-foreground">Hasta 100 documentos y movimientos por consulta.</p>
      </>}
    </div>
  </details>;
}
