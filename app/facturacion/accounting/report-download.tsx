"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";

export function ReportDownload({
  report,
  dateFrom,
  dateTo,
  accountId,
  pdf = false,
}: {
  report: string;
  dateFrom: string;
  dateTo: string;
  accountId?: string;
  pdf?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);

  async function download(format: "xlsx" | "pdf") {
    if (lock.current) return;

    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const params = new URLSearchParams({
        report, format, dateFrom, dateTo,
      });

      if (accountId) params.set("accountId", accountId);

      const res = await fetch(
        `/api/accounting/reports/export?${params.toString()}`,
        { cache: "no-store" }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(
          data?.message || data?.error ||
          `No se pudo exportar (HTTP ${res.status}).`
        );
      }

      const contentType = res.headers.get("content-type") ?? "";

      if (
        (format === "pdf" && !contentType.includes("application/pdf")) ||
        (format === "xlsx" && !contentType.includes("spreadsheetml"))
      ) {
        throw new Error("El servidor no devolvió el archivo solicitado.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `${report}-${dateTo}.${format}`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de exportación.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline"
          disabled={busy}
          onClick={() => download("xlsx")}>
          {busy ? "Exportando..." : "Exportar Excel"}
        </Button>
        {pdf && (
          <Button size="sm" variant="outline"
            disabled={busy}
            onClick={() => download("pdf")}>
            Exportar PDF
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">{error}</p>
      )}
    </div>
  );
}
