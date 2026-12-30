"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileSearch, Loader2, MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import { NewOrderGlyph } from "@/components/appsolux/sales/order-icons";

type OrderRow = {
  id: string;
  number: number;
  issueDate: string;
  customerName: string;
  total: string;
  status: string;
  sellerName: string | null;
  convertedSaleId: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmada",
  CONVERTED: "Facturada",
  CANCELLED: "Cancelada",
};
const STATUS_COLORS: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600",
  CONFIRMED: "bg-blue-50 text-blue-700",
  CONVERTED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-red-50 text-red-700",
};

export function SalesOrdersClient() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [acting, setActing] = useState<string | null>(null);

  function buildParams() {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (status) params.set("status", status);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("page", String(page));
    params.set("perPage", String(perPage));
    return params;
  }

  const fetchVersion = useRef(0);

  useEffect(() => {
    const version = ++fetchVersion.current;
    const params = buildParams();

    fetch(`/api/facturacion/sales-orders?${params}`)
      .then((res) => res.json())
      .then((data) => {
        if (fetchVersion.current !== version) return;
        if (data.ok) {
          setOrders(data.orders);
          setTotal(data.total);
          setTotalPages(data.totalPages);
        }
        setLoading(false);
      })
      .catch(() => {
        if (fetchVersion.current === version) setLoading(false);
      });
  }, [search, status, from, to, page, perPage]); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchOrders() {
    const version = ++fetchVersion.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/facturacion/sales-orders?${buildParams()}`);
      const data = await res.json();
      if (fetchVersion.current !== version) return;
      if (data.ok) {
        setOrders(data.orders);
        setTotal(data.total);
        setTotalPages(data.totalPages);
      }
    } finally {
      if (fetchVersion.current === version) setLoading(false);
    }
  }

  async function handleAction(orderId: string, action: string) {
    setActing(orderId);
    try {
      const res = await fetch(`/api/facturacion/sales-orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (action === "convert" && data.draftId) {
        router.push(`${routes.facturacionSalesNew}?draftId=${data.draftId}`);
        return;
      }
      fetchOrders();
    } finally {
      setActing(null);
      setOpenMenu(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button asChild size="sm" className="h-10 gap-2 rounded-xl bg-facturom-primary px-4 text-sm font-semibold hover:bg-facturom-primary-soft">
          <Link href={routes.facturacionSalesOrdersNew}>
            <NewOrderGlyph size={18} className="text-white" />
            Nueva orden
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-[22px] border border-slate-200 bg-slate-50/70 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_auto_150px_150px_80px_auto]">
          <div className="flex items-center gap-2">
            <Input
              placeholder="Buscar por cliente, identificación..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { setSearch(searchInput); setPage(1); } }}
            />
          </div>
          <select
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          >
            <option value="">Todos</option>
            <option value="DRAFT">Borrador</option>
            <option value="CONFIRMED">Confirmada</option>
            <option value="CONVERTED">Facturada</option>
            <option value="CANCELLED">Cancelada</option>
          </select>
          <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Desde" />
          <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Hasta" />
          <select
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            value={perPage}
            onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}
            aria-label="Filas"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <Button className="bg-facturom-primary hover:bg-facturom-primary-soft" onClick={() => { setSearch(searchInput); setPage(1); }}>Buscar</Button>
        </div>
      </div>

      {/* Table */}
      <div className="hidden overflow-x-auto rounded-[22px] border border-slate-200 bg-white md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-[#000345] text-[11px] uppercase tracking-[.14em] text-white">
            <tr>
              <th className="px-5 py-4">Número</th>
              <th>Emisión</th>
              <th>Cliente</th>
              <th className="text-right">Total</th>
              <th>Estado</th>
              <th>Vendedor</th>
              <th className="sticky right-0 bg-[#000345] pr-5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
            ) : orders.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-400"><FileSearch className="mx-auto mb-2 h-6 w-6 text-slate-300" />No se encontraron órdenes.</td></tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="transition-colors hover:bg-violet-50/35">
                  <td className="px-5 py-4 font-mono text-sm font-medium text-slate-950">OV-{String(order.number).padStart(6, "0")}</td>
                  <td className="whitespace-nowrap text-slate-600">
                    {new Date(order.issueDate).toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" })}
                  </td>
                  <td className="max-w-56 truncate font-medium">{order.customerName}</td>
                  <td className="text-right font-mono text-base font-bold text-slate-950">${Number(order.total).toFixed(2)}</td>
                  <td>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_COLORS[order.status] ?? ""}`}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </span>
                  </td>
                  <td className="text-slate-600">{order.sellerName ?? "—"}</td>
                  <td className="sticky right-0 bg-white pr-5">
                    <div className="relative flex items-center justify-end">
                      <Button variant="ghost" size="icon" onClick={() => setOpenMenu(openMenu === order.id ? null : order.id)} aria-label="Más acciones">
                        {acting === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                      </Button>
                      {openMenu === order.id && (
                        <div className="absolute right-0 top-10 z-20 w-48 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-xl">
                          <button className="block w-full rounded-lg px-3 py-2 text-sm hover:bg-violet-50" onClick={() => { window.open(`/api/facturacion/sales-orders/${order.id}/pdf`, "_blank"); setOpenMenu(null); }}>
                            Imprimir PDF
                          </button>
                          {order.status === "DRAFT" && (
                            <button className="block w-full rounded-lg px-3 py-2 text-sm hover:bg-violet-50" onClick={() => handleAction(order.id, "confirm")}>
                              Confirmar
                            </button>
                          )}
                          {(order.status === "DRAFT" || order.status === "CONFIRMED") && (
                            <button className="block w-full rounded-lg px-3 py-2 text-sm font-medium text-facturom-primary hover:bg-violet-50" onClick={() => handleAction(order.id, "convert")}>
                              Convertir en factura
                            </button>
                          )}
                          {order.status !== "CONVERTED" && order.status !== "CANCELLED" && (
                            <button className="block w-full rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50" onClick={() => handleAction(order.id, "cancel")}>
                              Anular
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 md:hidden">
        {loading ? (
          <div className="py-12 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" /></div>
        ) : orders.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <FileSearch className="mx-auto mb-3 h-8 w-8 text-slate-300" />
            No se encontraron órdenes.
          </div>
        ) : (
          orders.map((order) => (
            <article key={order.id} className="rounded-[20px] border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-semibold">OV-{String(order.number).padStart(6, "0")}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(order.issueDate).toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" })}
                  </p>
                </div>
                <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_COLORS[order.status] ?? ""}`}>
                  {STATUS_LABELS[order.status] ?? order.status}
                </span>
              </div>
              <div className="my-3 border-t border-slate-100 pt-3">
                <p className="font-medium">{order.customerName}</p>
                {order.sellerName && <p className="text-xs text-slate-400">Vendedor: {order.sellerName}</p>}
              </div>
              <div className="flex items-center justify-between">
                <p className="font-mono text-xl font-black">${Number(order.total).toFixed(2)}</p>
                <div className="flex gap-1">
                  <Button variant="outline" size="sm" onClick={() => window.open(`/api/facturacion/sales-orders/${order.id}/pdf`, "_blank")}>PDF</Button>
                  {(order.status === "DRAFT" || order.status === "CONFIRMED") && (
                    <Button size="sm" className="bg-facturom-primary text-white hover:bg-facturom-primary-soft" onClick={() => handleAction(order.id, "convert")}>Facturar</Button>
                  )}
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Pagination */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <p className="text-xs text-slate-500">
          {total === 0
            ? "0 órdenes"
            : `${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} de ${total} órdenes`}
        </p>
        <p className="text-center text-sm font-semibold text-slate-700">Página {page} de {totalPages}</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="disabled:text-slate-300">
            <ChevronLeft className="h-4 w-4" />Anterior
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="border-facturom-primary/25 text-facturom-primary disabled:border-slate-200 disabled:text-slate-300"
          >
            Siguiente<ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
