"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileSearch } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  GearGlyph,
  ViewGlyph,
  EditGlyph,
  DuplicateGlyph,
  PrintProformaGlyph,
  ConvertOrderGlyph,
  ConvertInvoiceGlyph,
  CancelGlyph,
} from "@/components/appsolux/sales/proforma-icons";

type ProformaRow = {
  id: string;
  number: string;
  customerName: string;
  customerIdentification: string;
  total: string;
  issueDate: string;
  createdAt: string;
  status: string;
  validUntil: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Activa",
  VOIDED: "Anulada",
  CONVERTED: "Convertida",
};
const STATUS_COLORS: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  VOIDED: "bg-red-50 text-red-700",
  CONVERTED: "bg-blue-50 text-blue-700",
};

function money(value: string | null) {
  return value === null ? "—" : `$${Number(value).toFixed(2)}`;
}

function dateParts(value: string | null) {
  if (!value) return { date: "—", time: "" };
  const d = new Date(value);
  return {
    date: d.toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString("es-EC", { hour: "2-digit", minute: "2-digit" }),
  };
}

function ActionsMenu({
  item,
  onDuplicate,
}: {
  item: ProformaRow;
  onDuplicate: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
        aria-label="Acciones"
        aria-expanded={open}
      >
        <GearGlyph size={18} />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-30 w-56 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-xl">
          <Link
            href={`/facturacion/proformas/${item.id}`}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-violet-50"
          >
            <ViewGlyph size={16} className="text-slate-500" />
            Ver
          </Link>
          {item.status === "ACTIVE" && (
            <Link
              href={`/facturacion/proformas/${item.id}`}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-violet-50"
            >
              <EditGlyph size={16} className="text-slate-500" />
              Editar
            </Link>
          )}
          <button
            type="button"
            onClick={() => { setOpen(false); onDuplicate(item.id); }}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-violet-50"
          >
            <DuplicateGlyph size={16} className="text-slate-500" />
            Duplicar
          </button>
          <a
            href={`/api/basic/proformas/${item.id}/pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-violet-50"
            onClick={() => setOpen(false)}
          >
            <PrintProformaGlyph size={16} className="text-slate-500" />
            Imprimir PDF
          </a>
          {item.status === "ACTIVE" && (
            <>
              <button
                type="button"
                disabled
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
                title="Próximamente"
              >
                <ConvertOrderGlyph size={16} />
                Convertir en orden
              </button>
              <button
                type="button"
                disabled
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 cursor-not-allowed"
                title="Próximamente"
              >
                <ConvertInvoiceGlyph size={16} />
                Convertir en factura
              </button>
              <button
                type="button"
                disabled
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-400 cursor-not-allowed"
                title="Próximamente"
              >
                <CancelGlyph size={16} />
                Anular
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function ProformaListClient({
  items,
  page,
  totalPages,
  totalItems,
  search,
  from,
  to,
  perPage,
  basePath,
}: {
  items: ProformaRow[];
  page: number;
  totalPages: number;
  totalItems: number;
  search: string;
  from: string;
  to: string;
  perPage: number;
  basePath: string;
}) {
  const router = useRouter();
  const [duplicating, setDuplicating] = useState<string | null>(null);

  function hrefFor(updates: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();
    const values: Record<string, string | number | undefined> = {
      search: search || undefined,
      from: from || undefined,
      to: to || undefined,
      perPage,
      page,
      ...updates,
    };
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== "" && value !== 1 && !(key === "perPage" && value === 10))
        params.set(key, String(value));
    });
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  async function handleDuplicate(id: string) {
    if (duplicating) return;
    setDuplicating(id);
    try {
      const getRes = await fetch(`/api/basic/proformas/${id}`);
      if (!getRes.ok) return;
      const data = await getRes.json();
      const proforma = data.proforma;
      if (!proforma) return;
      const items = (proforma.items ?? []).map((item: Record<string, unknown>) => ({
        productId: item.productId,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        discount: Number(item.discount ?? 0),
        taxRate: Number(item.taxRate ?? 0),
        observation: item.observation ?? "",
      }));
      const postRes = await fetch("/api/basic/proformas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: proforma.customerId ?? undefined,
          establishmentId: proforma.establishmentId ?? undefined,
          issueDate: new Date().toISOString().slice(0, 10),
          validUntil: undefined,
          observation: proforma.observation ?? "",
          items,
        }),
      });
      const result = await postRes.json();
      if (result.ok && result.proforma?.id) {
        router.push(`/facturacion/proformas/${result.proforma.id}`);
      } else {
        router.refresh();
      }
    } finally {
      setDuplicating(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* ── Search + filter form ────────────────────────────── */}
      <form className="rounded-[22px] border border-slate-200 bg-slate-50/70 p-4">
        <div className="grid gap-3 sm:grid-cols-[160px_160px_1fr_100px_auto]">
          <Input name="from" type="date" defaultValue={from} aria-label="Desde" />
          <Input name="to" type="date" defaultValue={to} aria-label="Hasta" />
          <Input
            name="search"
            defaultValue={search}
            placeholder="Secuencial, cliente o identificación"
          />
          <select
            name="perPage"
            defaultValue={String(perPage)}
            aria-label="Resultados por página"
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
          >
            <option value="10">10 filas</option>
            <option value="25">25 filas</option>
            <option value="50">50 filas</option>
            <option value="100">100 filas</option>
          </select>
          <Button className="bg-facturom-primary hover:bg-facturom-primary-soft">Buscar</Button>
        </div>
      </form>

      {/* ── Desktop table ───────────────────────────────────── */}
      <div className="hidden overflow-x-auto rounded-[22px] border border-slate-200 bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-[#000345] text-[11px] uppercase tracking-[.14em] text-white">
            <tr>
              <th className="px-4 py-4 w-12">#</th>
              <th className="px-4">Secuencial</th>
              <th className="px-4">Beneficiario</th>
              <th className="px-4 text-right">Total</th>
              <th className="px-4">Emisión</th>
              <th className="px-4">Registro</th>
              <th className="px-4">Tipo</th>
              <th className="px-4">Doc. relacionado</th>
              <th className="sticky right-0 bg-[#000345] px-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item, index) => {
              const issued = dateParts(item.issueDate);
              const created = dateParts(item.createdAt);
              return (
                <tr key={item.id} className="transition-colors hover:bg-violet-50/35">
                  <td className="px-4 py-4 text-slate-400">{(page - 1) * perPage + index + 1}</td>
                  <td className="px-4 py-4">
                    <p className="font-mono font-semibold text-slate-950">{item.number}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="max-w-48 truncate font-medium">{item.customerName}</p>
                    <p className="text-xs text-slate-400">{item.customerIdentification}</p>
                  </td>
                  <td className="px-4 py-4 text-right font-mono text-base font-bold text-slate-950">
                    {money(item.total)}
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-slate-800">{issued.date}</p>
                    <p className="text-xs text-slate-400">{issued.time}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-slate-800">{created.date}</p>
                    <p className="text-xs text-slate-400">{created.time}</p>
                  </td>
                  <td className="px-4 py-4">
                    <span className="text-xs text-slate-500">Proforma</span>
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-400">—</td>
                  <td className="sticky right-0 bg-white px-4">
                    <ActionsMenu item={item} onDuplicate={handleDuplicate} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── Mobile cards ────────────────────────────────────── */}
      <div className="space-y-3 md:hidden">
        {items.map((item) => {
          const issued = dateParts(item.issueDate);
          return (
            <article key={item.id} className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Proforma</p>
                  <p className="mt-1 font-mono text-sm font-semibold">{item.number}</p>
                </div>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_COLORS[item.status] ?? "bg-slate-100 text-slate-600"}`}>
                  {STATUS_LABELS[item.status] ?? item.status}
                </span>
              </div>
              <div className="my-3 border-t border-slate-100 pt-3">
                <p className="font-medium">{item.customerName}</p>
                <p className="text-xs text-slate-500">{item.customerIdentification} · {issued.date}</p>
              </div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-xl font-black">{money(item.total)}</p>
                <ActionsMenu item={item} onDuplicate={handleDuplicate} />
              </div>
            </article>
          );
        })}
      </div>

      {/* ── Empty state ─────────────────────────────────────── */}
      {items.length === 0 && (
        <div className="py-12 text-center text-sm text-slate-500">
          <FileSearch className="mx-auto mb-3 h-8 w-8 text-slate-300" />
          No hay proformas que coincidan con los filtros.
        </div>
      )}

      {/* ── Pagination ──────────────────────────────────────── */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div>
          <p className="text-xs text-slate-500">
            {totalItems === 0
              ? "0 proformas"
              : `${(page - 1) * perPage + 1}–${Math.min(page * perPage, totalItems)} de ${totalItems} proformas`}
          </p>
        </div>
        <p className="text-center text-sm font-semibold text-slate-700">
          Página {page} de {totalPages}
        </p>
        <div className="flex justify-end gap-2">
          <Button
            asChild={page > 1}
            variant="outline"
            size="sm"
            disabled={page <= 1}
            className="disabled:text-slate-300"
          >
            {page > 1 ? (
              <Link href={hrefFor({ page: page - 1 })}>
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </Link>
            ) : (
              <span>
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </span>
            )}
          </Button>
          <Button
            asChild={page < totalPages}
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            className="border-facturom-primary/25 text-facturom-primary disabled:border-slate-200 disabled:text-slate-300"
          >
            {page < totalPages ? (
              <Link href={hrefFor({ page: page + 1 })}>
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </Link>
            ) : (
              <span>
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
