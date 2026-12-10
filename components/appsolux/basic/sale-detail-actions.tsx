"use client";
import { useFinancialRequest } from "@/lib/client/financial-request";
import { SaleRefundPanel } from "./sale-refund-panel";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { SriDownloadButton } from "@/components/appsolux/sri/sri-download-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SriCancellationModal } from "@/components/appsolux/sri/sri-cancellation-modal";
import { routes } from "@/config/routes";

export function SaleDetailActions({
  saleId,
  canCancel,
  canPay,
  pendingAmount,
  sriDocumentStatus,
  hasSriDocument = false,
  sriDocumentId,
}: {
  saleId: string;
  canCancel: boolean;
  canPay: boolean;
  pendingAmount: number;
  sriDocumentStatus?: string | null;
  hasSriDocument?: boolean;
  sriDocumentId?: string | null;
}) {
  const router = useRouter();
  const financialFetch = useFinancialRequest();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelReasonSelect, setCancelReasonSelect] = useState("");
  const [cancelReasonText, setCancelReasonText] = useState("");
  const [cancelling, setCancelling] = useState(false);

  const computedReason = cancelReasonSelect === "other" ? cancelReasonText : cancelReasonSelect;

  async function handleConfirmCancel() {
    if (!computedReason) return;
    setCancelling(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/basic/sales/${saleId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: computedReason }),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) {
        if (response.status === 403) throw new Error("No tiene permisos para cancelar ventas.");
        if (response.status === 409) throw new Error(result.message ?? "No se puede cancelar esta venta. Utilice la anulación SRI.");
        throw new Error(result.message ?? "No se pudo cancelar venta.");
      }
      setShowCancelConfirm(false);
      setMessage("Venta cancelada.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo cancelar.");
    } finally {
      setCancelling(false);
    }
  }

  async function addPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await financialFetch(`/api/basic/sales/${saleId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: String(form.get("method") ?? "cash"),
          amount: Number(form.get("amount") ?? 0),
        }),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string };
      if (!response.ok || !result.ok) throw new Error(result.message ?? "No se pudo registrar abono.");
      setMessage("Abono registrado.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "No se pudo registrar abono.");
    }
  }

  const sriBlocked =
    sriDocumentStatus === "AUTHORIZED" ||
    sriDocumentStatus === "SIGNED" ||
    sriDocumentStatus === "SENT";

  return (
    <div className="space-y-4 print:hidden">
      <SaleRefundPanel saleId={saleId} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={() => window.print()}>
          Imprimir recibo
        </Button>
        {!hasSriDocument && (
          <SriDownloadButton
            href={`/api/basic/sales/${saleId}/download-receipt`}
            label="Recibo PDF"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          />
        )}
        <Button asChild variant="outline">
          <Link href={routes.basicSales}>Volver</Link>
        </Button>

        {canCancel && !sriBlocked && (
          <Button type="button" variant="destructive" onClick={() => setShowCancelConfirm(true)}>
            Cancelar venta
          </Button>
        )}

        {canCancel && sriDocumentStatus === "AUTHORIZED" && sriDocumentId && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowCancelModal(true)}
            className="border-red-200 text-red-700 hover:bg-red-50"
          >
            Anular factura SRI
          </Button>
        )}
      </div>

      {canCancel && (sriDocumentStatus === "SIGNED" || sriDocumentStatus === "SENT") && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          No se puede cancelar mientras la factura SRI está en proceso. Espera a que sea
          autorizada o rechazada.
        </p>
      )}

      {canPay && (
        <form
          onSubmit={addPayment}
          className="grid gap-3 rounded-md border p-3 md:grid-cols-[160px_160px_auto]"
        >
          <div className="space-y-1">
            <Label>Método</Label>
            <select name="method" className="h-9 w-full rounded-md border bg-background px-3 text-sm">
              <option value="cash">Efectivo</option>
              <option value="transfer">Transferencia</option>
              <option value="card">Tarjeta</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>Abono</Label>
            <Input name="amount" type="number" step="0.01" min="0.01" max={pendingAmount} required />
          </div>
          <div className="flex items-end">
            <Button type="submit">Registrar abono</Button>
          </div>
        </form>
      )}

      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {showCancelConfirm && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-3">
          <p className="text-sm font-medium text-red-800">
            ¿Está seguro de que desea cancelar esta venta? Esta acción no se puede deshacer.
          </p>
          <div className="space-y-1">
            <Label className="text-sm text-red-700">Motivo de cancelación</Label>
            <select
              value={cancelReasonSelect}
              onChange={(e) => { setCancelReasonSelect(e.target.value); setCancelReasonText(""); }}
              className="h-9 w-full rounded-md border border-red-200 bg-white px-3 text-sm"
            >
              <option value="">Seleccione un motivo…</option>
              <option value="Error en productos">Error en productos</option>
              <option value="Error en precio">Error en precio</option>
              <option value="Cliente desistió">Cliente desistió</option>
              <option value="Venta duplicada">Venta duplicada</option>
              <option value="other">Otro motivo</option>
            </select>
          </div>
          {cancelReasonSelect === "other" && (
            <div className="space-y-1">
              <Label className="text-sm text-red-700">Especifique el motivo</Label>
              <Input
                value={cancelReasonText}
                onChange={(e) => setCancelReasonText(e.target.value)}
                placeholder="Describa el motivo de cancelación"
                className="border-red-200"
              />
            </div>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={!computedReason || cancelling}
              onClick={handleConfirmCancel}
            >
              {cancelling ? "Cancelando…" : "Confirmar cancelación"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={cancelling}
              onClick={() => { setShowCancelConfirm(false); setCancelReasonSelect(""); setCancelReasonText(""); }}
            >
              No, volver
            </Button>
          </div>
        </div>
      )}

      {showCancelModal && sriDocumentId && (
        <SriCancellationModal
          sriDocumentId={sriDocumentId}
          onClose={() => setShowCancelModal(false)}
          onSuccess={() => {
            setShowCancelModal(false);
            setMessage("Solicitud de anulación enviada. La factura no se marcará como anulada hasta que el SRI confirme la anulación.");
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
