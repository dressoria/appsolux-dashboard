"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type SriDocStatus = string;

type Props = {
  documentId: string;
  status: SriDocStatus;
  documentType: string;
  emailStatus?: string;
  onActionComplete?: () => void;
  emitRoute?: string;
  applyEffectsRoute?: string;
};

export function SriDocumentActions({
  documentId,
  status,
  documentType,
  emailStatus,
  onActionComplete,
  emitRoute,
  applyEffectsRoute,
}: Props) {
  const [busy, setBusy] = useState(false);

  async function callApi(url: string, method = "POST", body?: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await res.json();
      if (!res.ok) alert(data.error ?? "Error en la operación.");
      onActionComplete?.();
    } finally {
      setBusy(false);
    }
  }

  const baseUrl = `/api/sri/documents/${documentId}`;
  const effectiveEmitRoute = emitRoute ?? `/api/sri/documents/from-${routeSlug(documentType)}`;

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {status === "DRAFT" && (
        <Button
          variant="ghost"
          size="sm"
          className="text-blue-600 text-xs"
          disabled={busy}
          onClick={() => callApi(effectiveEmitRoute, "POST", { sriDocumentId: documentId })}
        >
          Emitir SRI
        </Button>
      )}

      {status === "AUTHORIZED" && applyEffectsRoute && (
        <Button
          variant="ghost"
          size="sm"
          className="text-emerald-600 text-xs"
          disabled={busy}
          onClick={() => callApi(applyEffectsRoute)}
        >
          Aplicar efectos
        </Button>
      )}

      {(status === "SIGNED" || status === "SENT" || status === "AUTHORIZED") && (
        <Button
          variant="ghost"
          size="sm"
          className="text-slate-600 text-xs"
          disabled={busy}
          onClick={() => {
            window.open(`${baseUrl}/download-ride`, "_blank");
          }}
        >
          RIDE
        </Button>
      )}

      {status === "AUTHORIZED" && (
        <Button
          variant="ghost"
          size="sm"
          className="text-slate-600 text-xs"
          disabled={busy}
          onClick={() => {
            window.open(`${baseUrl}/download-authorized-xml`, "_blank");
          }}
        >
          XML
        </Button>
      )}

      {status === "AUTHORIZED" && emailStatus !== "SENT" && (
        <Button
          variant="ghost"
          size="sm"
          className="text-amber-600 text-xs"
          disabled={busy}
          onClick={() => callApi(`${baseUrl}/resend-email`)}
        >
          Enviar email
        </Button>
      )}

      {(status === "SENT" || status === "READY_FOR_TESTING") && (
        <Button
          variant="ghost"
          size="sm"
          className="text-amber-600 text-xs"
          disabled={busy}
          onClick={() => callApi(`${baseUrl}/submission-jobs`, "POST")}
        >
          Consultar SRI
        </Button>
      )}
    </div>
  );
}

function routeSlug(documentType: string): string {
  const map: Record<string, string> = {
    INVOICE: "basic-sale",
    CREDIT_NOTE: "credit-note",
    DEBIT_NOTE: "debit-note",
    PURCHASE_SETTLEMENT: "settlement",
    WITHHOLDING: "withholding",
    REFERRAL_GUIDE: "remission-guide",
  };
  return map[documentType] ?? "basic-sale";
}
