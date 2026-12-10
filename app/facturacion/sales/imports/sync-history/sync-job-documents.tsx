"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type SyncDocumentView = {
  id: string;
  accessKey: string;
  queryDate: string;
  outcome: string;
  sriStatus: string | null;
  reasonCode: string | null;
  reason: string | null;
  externalDocument: {
    id: string;
    documentType: string;
    documentNumber: string;
    customerName: string | null;
    total: number;
  } | null;
};

const OUTCOME_BADGES: Record<string, { label: string; className: string }> = {
  IMPORTED: { label: "Importado", className: "bg-emerald-100 text-emerald-700" },
  DUPLICATE: { label: "Duplicado", className: "bg-slate-100 text-slate-600" },
  REJECTED: { label: "Rechazado", className: "bg-amber-100 text-amber-700" },
  ERROR: { label: "Error", className: "bg-red-100 text-red-700" },
  PENDING: { label: "Pendiente", className: "bg-blue-100 text-blue-700" },
};

const DOC_TYPE_LABELS: Record<string, string> = {
  INVOICE: "Factura",
  CREDIT_NOTE: "Nota de crédito",
  DEBIT_NOTE: "Nota de débito",
};

export function SyncJobDocuments({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const [docs, setDocs] = useState<SyncDocumentView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<string>("");
  const [xmlModal, setXmlModal] = useState<{ xml: string; accessKey: string } | null>(null);

  const fetchDocs = useCallback((p: number, outcome: string) => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(p), pageSize: "30" });
    if (outcome) params.set("outcome", outcome);
    fetch(`/api/sales-import/sync-jobs/${jobId}/documents?${params}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error ?? "Error al consultar documentos.");
        setDocs(data.documents);
        setTotalPages(data.totalPages);
        setTotal(data.total);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Error de conexión."))
      .finally(() => setLoading(false));
  }, [jobId]);

  useEffect(() => { fetchDocs(page, filter); }, [page, filter, fetchDocs]);

  async function viewXml(documentId: string, accessKey: string) {
    try {
      const res = await fetch(`/api/sales-import/documents/${documentId}/xml`);
      const data = await res.json();
      if (data.ok && data.xml) {
        setXmlModal({ xml: data.xml, accessKey });
      } else {
        setXmlModal({ xml: `<!-- XML no disponible: ${data.error ?? "desconocido"} -->`, accessKey });
      }
    } catch {
      setXmlModal({ xml: "<!-- Error al obtener XML -->", accessKey });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Documentos del trabajo</h3>
          <p className="text-xs text-slate-500">{total} comprobantes encontrados</p>
        </div>
        <Button variant="outline" size="sm" onClick={onClose}>Cerrar</Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {["", "IMPORTED", "DUPLICATE", "REJECTED", "ERROR"].map((value) => (
          <button
            key={value}
            onClick={() => { setFilter(value); setPage(1); }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${filter === value ? "bg-[#1E52F1] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
          >
            {value ? (OUTCOME_BADGES[value]?.label ?? value) : "Todos"}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="py-6 text-center text-sm text-slate-500">Cargando documentos…</p>
      ) : docs.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No se encontraron documentos con este filtro.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-3 py-2">Resultado</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Número</th>
                <th className="px-3 py-2">Cliente</th>
                <th className="px-3 py-2">Total</th>
                <th className="px-3 py-2">Fecha consulta</th>
                <th className="px-3 py-2">Detalle</th>
                <th className="px-3 py-2">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((doc) => {
                const badge = OUTCOME_BADGES[doc.outcome] ?? { label: doc.outcome, className: "bg-gray-100 text-gray-700" };
                return (
                  <tr key={doc.id} className="border-b last:border-0">
                    <td className="px-3 py-2">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>{badge.label}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {doc.externalDocument ? (DOC_TYPE_LABELS[doc.externalDocument.documentType] ?? doc.externalDocument.documentType) : "—"}
                    </td>
                    <td className="px-3 py-2 text-xs font-mono">
                      {doc.externalDocument?.documentNumber ?? doc.accessKey.slice(0, 17)}
                    </td>
                    <td className="px-3 py-2 text-xs">{doc.externalDocument?.customerName ?? "—"}</td>
                    <td className="px-3 py-2 text-xs tabular-nums">{doc.externalDocument ? `$${doc.externalDocument.total.toFixed(2)}` : "—"}</td>
                    <td className="px-3 py-2 text-xs">{new Date(doc.queryDate).toLocaleDateString("es-EC")}</td>
                    <td className="px-3 py-2 text-xs text-slate-500">{doc.reason ?? doc.reasonCode ?? "—"}</td>
                    <td className="px-3 py-2">
                      {doc.externalDocument && (
                        <button onClick={() => viewXml(doc.externalDocument!.id, doc.accessKey)} className="text-xs font-medium text-[#1E52F1] hover:underline">
                          Ver XML
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-slate-500">Página {page} de {totalPages}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Siguiente</Button>
          </div>
        </div>
      )}

      {xmlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setXmlModal(null)}>
          <div className="mx-4 max-h-[80vh] w-full max-w-3xl overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">XML del comprobante</p>
                <p className="text-xs text-slate-500 font-mono">{xmlModal.accessKey}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setXmlModal(null)}>Cerrar</Button>
            </div>
            <pre className="max-h-[65vh] overflow-auto p-4 text-xs text-slate-700">{xmlModal.xml}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
