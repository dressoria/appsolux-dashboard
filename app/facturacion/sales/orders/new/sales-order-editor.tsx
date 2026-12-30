"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import {
  NewOrderGlyph,
  SaveGlyph,
  PrintGlyph,
  TicketGlyph,
  BackGlyph,
  DeleteLineGlyph,
} from "@/components/appsolux/sales/order-icons";

type Customer = { id: string; name: string; identification: string | null; email: string | null; phone: string | null; address: string | null };
type Product = { id: string; name: string; code: string | null; description: string | null; price: number; price2: number | null; price3: number | null; stock: number; taxRate: number; taxCategory: string | null };
type Warehouse = { id: string; name: string };
type Establishment = { id: string; code: string; name: string };
type Line = {
  productId: string;
  productName: string;
  code: string | null;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  discountAmt: number;
  taxRate: number;
  taxCategory: string | null;
  observation: string;
};

const money = (v: number) => `$${v.toFixed(2)}`;
const dateInput = (d: Date) => d.toISOString().slice(0, 10);
const TAX_CATEGORIES = [
  { value: "TAXABLE", label: "IVA" },
  { value: "ZERO", label: "IVA 0%" },
  { value: "NON_OBJECT", label: "No objeto" },
  { value: "EXEMPT", label: "Exento" },
];

export function SalesOrderEditor({
  currentUserName,
  customers,
  products,
  warehouses,
  establishments = [],
  savedOrderId,
}: {
  currentUserName: string;
  customers: Customer[];
  products: Product[];
  warehouses: Warehouse[];
  establishments?: Establishment[];
  savedOrderId?: string;
}) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const [establishmentId, setEstablishmentId] = useState(establishments[0]?.id ?? "");
  const [issueDate] = useState(dateInput(new Date()));
  const [expectedDate, setExpectedDate] = useState("");
  const [sellerName, setSellerName] = useState(currentUserName);
  const [observation, setObservation] = useState("");
  const [priceTier, setPriceTier] = useState("PVP1");
  const [lines, setLines] = useState<Line[]>([]);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [generalDiscPct, setGeneralDiscPct] = useState("");
  const [generalDiscAmt, setGeneralDiscAmt] = useState("");
  const savingRef = useRef(false);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filteredCustomers = customerSearch.trim()
    ? customers.filter((c) =>
        [c.name, c.identification, c.email, c.phone].some((v) =>
          v?.toLowerCase().includes(customerSearch.toLowerCase()),
        ),
      ).slice(0, 10)
    : [];

  const filteredProducts = productSearch.trim()
    ? products.filter((p) =>
        [p.name, p.code, p.description].some((v) =>
          v?.toLowerCase().includes(productSearch.toLowerCase()),
        ),
      ).slice(0, 10)
    : [];

  function addLine(productId: string) {
    const p = productById.get(productId);
    if (!p) return;
    const existing = lines.findIndex((l) => l.productId === productId);
    if (existing >= 0) {
      setLines((prev) => prev.map((l, i) => (i === existing ? { ...l, quantity: l.quantity + 1 } : l)));
      return;
    }
    const price = priceTier === "PVP2" && p.price2 ? p.price2 : priceTier === "PVP3" && p.price3 ? p.price3 : p.price;
    setLines((prev) => [...prev, {
      productId,
      productName: p.name,
      code: p.code,
      quantity: 1,
      unitPrice: price,
      discountPct: 0,
      discountAmt: 0,
      taxRate: p.taxRate,
      taxCategory: p.taxCategory,
      observation: "",
    }]);
    setProductSearch("");
  }

  function updateLine(index: number, patch: Partial<Line>) {
    setLines((prev) => prev.map((l, i) => {
      if (i !== index) return l;
      const updated = { ...l, ...patch };
      const gross = updated.quantity * updated.unitPrice;
      if ("discountPct" in patch && patch.discountPct !== undefined) {
        const pct = Math.min(Math.max(patch.discountPct, 0), 100);
        updated.discountPct = pct;
        updated.discountAmt = Math.min(Number((gross * pct / 100).toFixed(2)), gross);
      } else if ("discountAmt" in patch && patch.discountAmt !== undefined) {
        const amt = Math.min(Math.max(patch.discountAmt, 0), gross);
        updated.discountAmt = amt;
        updated.discountPct = gross > 0 ? Number((amt / gross * 100).toFixed(4)) : 0;
      }
      return updated;
    }));
  }

  function removeLine(index: number) {
    setLines((prev) => prev.filter((_, i) => i !== index));
  }

  function applyPriceList() {
    setLines((prev) => prev.map((l) => {
      const p = productById.get(l.productId);
      if (!p) return l;
      const price = priceTier === "PVP2" && p.price2 ? p.price2 : priceTier === "PVP3" && p.price3 ? p.price3 : p.price;
      return { ...l, unitPrice: price };
    }));
  }

  function applyGeneralDiscountPct() {
    const pct = Math.min(Math.max(Number(generalDiscPct) || 0, 0), 100);
    if (pct === 0) return;
    setLines((prev) => prev.map((l) => {
      const gross = l.quantity * l.unitPrice;
      const amt = Math.min(Number((gross * pct / 100).toFixed(2)), gross);
      return { ...l, discountPct: pct, discountAmt: amt };
    }));
  }

  function applyGeneralDiscountAmt() {
    const totalAmt = Math.max(Number(generalDiscAmt) || 0, 0);
    if (totalAmt === 0) return;
    const totalGross = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    if (totalGross === 0) return;
    setLines((prev) => prev.map((l) => {
      const gross = l.quantity * l.unitPrice;
      const proportion = gross / totalGross;
      const amt = Math.min(Number((totalAmt * proportion).toFixed(2)), gross);
      const pct = gross > 0 ? Number((amt / gross * 100).toFixed(4)) : 0;
      return { ...l, discountPct: pct, discountAmt: amt };
    }));
  }

  const computedLines = lines.map((l) => {
    const gross = l.quantity * l.unitPrice;
    const disc = Math.min(l.discountAmt, gross);
    const subtotal = gross - disc;
    const tax = Number((subtotal * l.taxRate / 100).toFixed(2));
    return { ...l, discountAmt: disc, gross, subtotal, tax, total: subtotal + tax };
  });

  const totalDiscount = computedLines.reduce((s, l) => s + l.discountAmt, 0);
  const totalSubtotal = computedLines.reduce((s, l) => s + l.subtotal, 0);
  const totalTax = computedLines.reduce((s, l) => s + l.tax, 0);
  const totalGrand = totalSubtotal + totalTax;

  const subtotalIvaNonZero = computedLines.filter((l) => l.taxRate > 0 && l.taxCategory !== "NON_OBJECT" && l.taxCategory !== "EXEMPT").reduce((s, l) => s + l.subtotal, 0);
  const subtotalIvaZero = computedLines.filter((l) => l.taxRate === 0 && (l.taxCategory === "ZERO" || l.taxCategory === "TAXABLE" || !l.taxCategory)).reduce((s, l) => s + l.subtotal, 0);
  const subtotalNonObject = computedLines.filter((l) => l.taxCategory === "NON_OBJECT").reduce((s, l) => s + l.subtotal, 0);
  const subtotalExempt = computedLines.filter((l) => l.taxCategory === "EXEMPT").reduce((s, l) => s + l.subtotal, 0);

  async function save(asDraft: boolean) {
    if (savingRef.current) return;
    if (lines.length === 0) { setMessage("Agregue al menos un producto."); return; }
    savingRef.current = true;
    setSaving(true);
    setMessage("");

    const body = {
      customerId: customerId || null,
      warehouseId: warehouseId || null,
      issueDate,
      expectedDate: expectedDate || null,
      sellerName: sellerName || null,
      observation: observation || null,
      status: asDraft ? "DRAFT" : "CONFIRMED",
      subtotal: totalSubtotal,
      discount: totalDiscount,
      tax: totalTax,
      total: totalGrand,
      items: computedLines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        code: l.code,
        description: l.observation || null,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discount: l.discountAmt,
        taxRate: l.taxRate,
        taxCategory: l.taxCategory,
        subtotal: l.subtotal,
        tax: l.tax,
        total: l.total,
      })),
    };

    try {
      const res = await fetch("/api/facturacion/sales-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.ok) {
        router.push(routes.facturacionSalesOrders);
      } else {
        setMessage(data.error ?? "Error al guardar.");
      }
    } catch {
      setMessage("Error de conexión.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const selectedCustomer = customers.find((c) => c.id === customerId);

  return (
    <div className="space-y-5 pb-10">
      {/* ── Toolbar ─────────────────────────────────────── */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <Button asChild variant="outline" size="sm" className="h-10 gap-2 rounded-xl px-4 text-sm font-semibold">
          <Link href={routes.facturacionSalesOrdersNew}>
            <NewOrderGlyph size={18} />
            Nueva orden
          </Link>
        </Button>
        <div className="flex gap-2">
          <Button size="sm" className="h-10 gap-2 rounded-xl bg-facturom-primary px-4 text-sm font-semibold hover:bg-facturom-primary-soft" disabled={saving || !lines.length} onClick={() => save(false)}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <SaveGlyph size={18} className="text-white" />}
            Guardar
          </Button>
          <Button variant="outline" size="sm" className="h-10 gap-2 rounded-xl px-4 text-sm font-semibold" disabled={!savedOrderId} onClick={() => { if (savedOrderId) window.open(`/api/facturacion/sales-orders/${savedOrderId}/pdf`, "_blank"); }}>
            <PrintGlyph size={18} />
            Imprimir
          </Button>
          <Button variant="outline" size="sm" className="h-10 gap-2 rounded-xl px-4 text-sm font-semibold" disabled={!savedOrderId}>
            <TicketGlyph size={18} />
            Ticket
          </Button>
        </div>
        <div className="ml-auto">
          <Button asChild variant="outline" size="sm" className="h-10 gap-2 rounded-xl px-4 text-sm font-semibold">
            <Link href={routes.facturacionSalesOrders}>
              <BackGlyph size={18} />
              Volver
            </Link>
          </Button>
        </div>
      </div>

      {/* ── Two cards ───────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* LEFT — Order data */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#000345]">Datos de la orden</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Responsable principal</label>
              <Input value={sellerName} onChange={(e) => setSellerName(e.target.value)} className="h-9" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Establecimiento</label>
              <select className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)}>
                {establishments.length === 0 && <option value="">Sin establecimientos</option>}
                {establishments.map((e) => <option key={e.id} value={e.id}>{e.code} — {e.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Fecha de entrega</label>
              <Input type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} className="h-9" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">Creado por</label>
              <Input value={currentUserName} readOnly className="h-9 bg-slate-50 text-slate-500" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Observación</label>
            <textarea className="w-full rounded-md border border-input px-3 py-2 text-sm" rows={2} value={observation} onChange={(e) => setObservation(e.target.value)} />
          </div>
        </div>

        {/* RIGHT — Customer data */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#000345]">Datos del cliente</h2>
          <div className="relative">
            <div className="flex gap-2">
              <Input
                placeholder="Buscar por nombre, cédula, RUC o teléfono"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="h-9"
              />
              <Button variant="outline" size="sm" className="h-9 shrink-0" title="Crear cliente" onClick={() => window.open("/basic/customers?action=new", "_blank")}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {filteredCustomers.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y text-sm">
                {filteredCustomers.map((c) => (
                  <button key={c.id} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-violet-50" onClick={() => { setCustomerId(c.id); setCustomerSearch(""); }}>
                    <span className="font-medium">{c.name}</span>
                    <span className="text-slate-400">{c.identification}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {selectedCustomer ? (
            <div className="rounded-xl bg-slate-50 p-4 space-y-1">
              <div className="flex items-start justify-between">
                <p className="text-sm font-semibold text-slate-900">{selectedCustomer.name}</p>
                <button className="text-xs text-red-500 hover:underline" onClick={() => setCustomerId("")}>Quitar</button>
              </div>
              <p className="text-xs text-slate-600">{selectedCustomer.identification ?? "Sin identificación"}</p>
              {selectedCustomer.phone && <p className="text-xs text-slate-500">Tel: {selectedCustomer.phone}</p>}
              {selectedCustomer.address && <p className="text-xs text-slate-500">Dir: {selectedCustomer.address}</p>}
              {selectedCustomer.email && <p className="text-xs text-slate-500">{selectedCustomer.email}</p>}
            </div>
          ) : (
            <p className="rounded-xl bg-slate-50 px-4 py-6 text-center text-xs text-slate-400">Seleccione un cliente para ver sus datos</p>
          )}
        </div>
      </div>

      {/* ── Detail section ──────────────────────────────── */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-[#000345]">Detalle de la orden</h2>

        {/* Row 1: Warehouse, price list, apply */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[180px]">
            <label className="mb-1 block text-xs font-medium text-slate-500">Almacén o bodega</label>
            <select className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">Sin bodega</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="min-w-[130px]">
            <label className="mb-1 block text-xs font-medium text-slate-500">Lista de precios</label>
            <select className="h-9 w-full rounded-md border border-input bg-white px-3 text-sm" value={priceTier} onChange={(e) => setPriceTier(e.target.value)}>
              <option value="PVP1">PVP 1</option>
              <option value="PVP2">PVP 2</option>
              <option value="PVP3">PVP 3</option>
            </select>
          </div>
          <Button variant="outline" size="sm" className="h-9 rounded-lg" onClick={applyPriceList}>Aplicar</Button>
        </div>

        {/* Row 2: Search + general discounts */}
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-[250px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500">Buscar producto</label>
            <Input placeholder="Código, nombre o código de barras" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} className="h-9" />
            {filteredProducts.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl divide-y text-sm">
                {filteredProducts.map((p) => (
                  <button key={p.id} className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-violet-50" onClick={() => addLine(p.id)}>
                    <Plus className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-medium truncate">{p.name}</span>
                    <span className="ml-auto shrink-0 text-slate-400">{p.code}</span>
                    <span className="shrink-0 font-medium">{money(p.price)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-end gap-2">
            <div className="w-24">
              <label className="mb-1 block text-xs font-medium text-slate-500">Desc. %</label>
              <Input type="number" min={0} max={100} step={0.01} value={generalDiscPct} onChange={(e) => setGeneralDiscPct(e.target.value)} className="h-9" />
            </div>
            <Button variant="outline" size="sm" className="h-9 rounded-lg" onClick={applyGeneralDiscountPct}>Aplicar</Button>
          </div>
          <div className="flex items-end gap-2">
            <div className="w-24">
              <label className="mb-1 block text-xs font-medium text-slate-500">Desc. $</label>
              <Input type="number" min={0} step={0.01} value={generalDiscAmt} onChange={(e) => setGeneralDiscAmt(e.target.value)} className="h-9" />
            </div>
            <Button variant="outline" size="sm" className="h-9 rounded-lg" onClick={applyGeneralDiscountAmt}>Aplicar</Button>
          </div>
        </div>

        {/* Product table */}
        {lines.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-[#000345] text-[11px] uppercase tracking-[.14em] text-white">
                <tr>
                  <th className="px-3 py-3">#</th>
                  <th className="px-2">Acción</th>
                  <th className="px-2">Código</th>
                  <th className="px-2">Producto</th>
                  <th className="px-2">Observación</th>
                  <th className="px-2 text-right">Stock</th>
                  <th className="px-2 text-right">Cant.</th>
                  <th className="px-2 text-right">Precio</th>
                  <th className="px-2">IVA</th>
                  <th className="px-2 text-right">Desc. %</th>
                  <th className="px-2 text-right">Desc. $</th>
                  <th className="px-2 text-right">Subtotal</th>
                  <th className="px-2 text-right">IVA $</th>
                  <th className="px-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {computedLines.map((l, i) => {
                  const p = productById.get(l.productId);
                  return (
                    <tr key={l.productId} className="hover:bg-violet-50/35">
                      <td className="px-3 py-2 text-center text-xs text-slate-400">{i + 1}</td>
                      <td className="px-2 py-2 text-center">
                        <button onClick={() => removeLine(i)} className="text-red-400 hover:text-red-600" title="Eliminar">
                          <DeleteLineGlyph size={16} />
                        </button>
                      </td>
                      <td className="px-2 py-2 font-mono text-xs text-slate-500">{l.code ?? "—"}</td>
                      <td className="px-2 py-2 max-w-40 truncate font-medium">{l.productName}</td>
                      <td className="px-2 py-2">
                        <Input value={l.observation} onChange={(e) => updateLine(i, { observation: e.target.value })} className="h-7 w-28 text-xs" placeholder="—" />
                      </td>
                      <td className="px-2 py-2 text-right text-xs text-slate-500">{p?.stock ?? "—"}</td>
                      <td className="px-2 py-2">
                        <Input type="number" min={1} value={l.quantity} onChange={(e) => updateLine(i, { quantity: Math.max(1, Number(e.target.value)) })} className="h-7 w-16 text-right text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <Input type="number" min={0} step={0.01} value={l.unitPrice} onChange={(e) => updateLine(i, { unitPrice: Math.max(0, Number(e.target.value)) })} className="h-7 w-20 text-right text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <select
                          className="h-7 w-20 rounded border bg-white px-1 text-xs"
                          value={l.taxCategory ?? "TAXABLE"}
                          onChange={(e) => {
                            const cat = e.target.value;
                            const rate = cat === "ZERO" || cat === "NON_OBJECT" || cat === "EXEMPT" ? 0 : (p?.taxRate ?? 0);
                            updateLine(i, { taxCategory: cat, taxRate: rate });
                          }}
                        >
                          {TAX_CATEGORIES.map((tc) => <option key={tc.value} value={tc.value}>{tc.label}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-2">
                        <Input type="number" min={0} max={100} step={0.01} value={l.discountPct} onChange={(e) => updateLine(i, { discountPct: Number(e.target.value) })} className="h-7 w-16 text-right text-xs" />
                      </td>
                      <td className="px-2 py-2">
                        <Input type="number" min={0} step={0.01} value={l.discountAmt} onChange={(e) => updateLine(i, { discountAmt: Number(e.target.value) })} className="h-7 w-20 text-right text-xs" />
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-xs">{money(l.subtotal)}</td>
                      <td className="px-2 py-2 text-right font-mono text-xs">{money(l.tax)}</td>
                      <td className="px-2 py-2 text-right font-mono text-sm font-bold">{money(l.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {lines.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-400">Busque y agregue productos para comenzar.</p>
        )}
      </div>

      {/* ── Totals ──────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal</span><span className="font-medium tabular-nums">{money(totalSubtotal + totalDiscount)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal IVA ≠ 0%</span><span className="font-medium tabular-nums">{money(subtotalIvaNonZero)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal IVA 0%</span><span className="font-medium tabular-nums">{money(subtotalIvaZero)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">No objeto de impuesto</span><span className="font-medium tabular-nums">{money(subtotalNonObject)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">Exento de IVA</span><span className="font-medium tabular-nums">{money(subtotalExempt)}</span></div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex justify-between text-sm"><span className="text-slate-500">Descuento</span><span className="font-medium tabular-nums text-red-600">{money(totalDiscount)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">Subtotal después de descuento</span><span className="font-medium tabular-nums">{money(totalSubtotal)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">IVA</span><span className="font-medium tabular-nums">{money(totalTax)}</span></div>
          <div className="flex justify-between text-sm"><span className="text-slate-500">Total de la orden</span><span className="font-medium tabular-nums">{money(totalGrand)}</span></div>
          <hr className="border-slate-200" />
          <div className="flex justify-between text-lg font-black">
            <span className="text-[#000345]">Total a pagar</span>
            <span className="tabular-nums text-[#FF0099]">{money(totalGrand)}</span>
          </div>
        </div>
      </div>

      {/* ── Message + save buttons ──────────────────────── */}
      {message && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{message}</p>}

      <div className="flex flex-wrap gap-3">
        <Button className="h-10 gap-2 rounded-xl bg-facturom-primary px-6 text-sm font-semibold hover:bg-facturom-primary-soft" disabled={saving || !lines.length} onClick={() => save(false)}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <SaveGlyph size={18} className="text-white" />}
          Guardar como Confirmada
        </Button>
        <Button variant="outline" className="h-10 gap-2 rounded-xl px-6 text-sm font-semibold" disabled={saving || !lines.length} onClick={() => save(true)}>
          Guardar como Borrador
        </Button>
      </div>
    </div>
  );
}
