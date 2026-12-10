"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useFinancialRequest } from "@/lib/client/financial-request";
import { ActionForm, Notice, moneyLabel, selectOptions, value, type Field, type Options, type Row } from "@/components/appsolux/treasury/ui";

export function SaleRefundPanel({ saleId }: { saleId: string }) {
  const request = useFinancialRequest();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [obligation, setObligation] = useState<Row | null>(null), [options, setOptions] = useState<Options | null>(null);
  async function load() {
    setBusy(true); setError("");
    try {
      const responses = await Promise.all([fetch(`/api/basic/sales/${saleId}/refunds`), fetch("/api/treasury/options")]);
      const [refunds, choices] = await Promise.all(responses.map((r) => r.json()));
      if (!responses[0].ok || !responses[1].ok) throw new Error(refunds.message ?? choices.error ?? "No se pudo consultar la devolución.");
      setObligation(refunds.obligation); setOptions(choices); setOpen(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo consultar."); }
    finally { setBusy(false); }
  }
  const fields: Field[] = [
    { name: "salePaymentId", label: "Cobro original", type: "select", options: ((obligation?.payments ?? []) as Row[]).map((p) => ({ value: value(p,"id"), label: `${value(p,"method")} · ${moneyLabel(p.amount)} · ${value(p,"referenceNumber")}` })) },
    { name: "amount", label: "Importe efectivamente devuelto", type: "money", initial: value(obligation,"balance") },
    { name: "method", label: "Método de devolución", type: "select", options: [{ value: "transfer", label: "Transferencia" }, { value: "cash", label: "Efectivo" }, { value: "card", label: "Devolución por tarjeta confirmada" }] },
    { name: "accountId", label: "Cuenta de salida", type: "select", options: selectOptions(options?.accounts.filter((a) => a.type === "BANK" || a.type === "CASH") ?? []) },
    { name: "ledgerAccountId", label: "Cuenta contable de fondos", type: "select", options: selectOptions(options?.accountingAccounts?.filter((a) => a.rootType === "ASSET") ?? []) },
    ...(!obligation?.liabilityAccountId ? [{ name: "expenseAccountId", label: "Cuenta de gasto para venta sin asiento original", type: "select" as const, options: selectOptions(options?.accountingAccounts?.filter((a) => a.rootType === "COST_EXPENSE") ?? []) }] : []),
    { name: "reference", label: "Referencia de devolución" }, { name: "evidence", label: "Comprobante o evidencia de la devolución realizada" },
    { name: "paidAt", label: "Fecha efectiva (Ecuador)", type: "datetime-local", required: true },
  ];
  return <div className="space-y-3">
    <Button type="button" variant="outline" disabled={busy} onClick={() => { if (open) setOpen(false); else void load(); }}>Consultar y registrar devolución</Button>
    {error && <Notice error>{error}</Notice>}
    {open && (!obligation ? <Notice>Esta venta no tiene una obligación de devolución pendiente.</Notice> : <>
      <p>Estado: {value(obligation,"refundStatus")} · Pendiente: {moneyLabel(obligation.balance)}</p>
      {Number(obligation.balance) > 0 && <ActionForm title="Registrar devolución efectivamente realizada" fields={fields} busy={busy} close={() => setOpen(false)} help="Registra solo dinero ya devuelto con comprobante. Las devoluciones parciales conservan el saldo pendiente y el cobro original." submit={async (body) => {
        setBusy(true); setError("");
        try {
          const response = await request(`/api/basic/sales/${saleId}/refunds`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          const data = await response.json(); if (!response.ok) throw new Error(data.message ?? "No se pudo registrar la devolución.");
          await load();
        } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo registrar."); }
        finally { setBusy(false); }
      }} />}
      <ul className="text-sm">{((obligation.refunds ?? []) as Row[]).map((r) => <li key={value(r,"id")}>{value(r,"reference")} · {moneyLabel(r.amount)} · {value(r,"method")}</li>)}</ul>
    </>)}
  </div>;
}
