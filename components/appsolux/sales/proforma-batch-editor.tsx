"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  Trash2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { routes } from "@/config/routes";
import {
  BackGlyph,
  SaveAllGlyph,
  AddProformaGlyph,
  DuplicateGlyph,
} from "@/components/appsolux/sales/proforma-icons";

type Customer = {
  id: string;
  name: string;
  tradeName: string | null;
  identification: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
};
type Product = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  price: number;
  price2: number | null;
  price3: number | null;
  stock: number;
  taxRate: number;
};
type Establishment = { id: string; code: string; name: string };
type Line = {
  productId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  observation: string;
};

type ProformaCard = {
  key: number;
  customerId: string;
  customerSearch: string;
  establishmentId: string;
  issueDate: string;
  validUntil: string;
  observation: string;
  useShared: boolean;
  lines: Line[];
  expanded: boolean;
};

type SaveResult = {
  ok: boolean;
  id?: string;
  number?: string;
  error?: string;
};

const money = (value: number) =>
  new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(value);
const dateInput = (d: Date) => d.toISOString().slice(0, 10);

function defaultValidUntil() {
  const d = new Date();
  let added = 0;
  while (added < 8) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return dateInput(d);
}

function calcLine(line: Line, taxRate: number) {
  const gross = line.quantity * line.unitPrice;
  const discount = Math.min(line.discount, gross);
  const subtotal = gross - discount;
  const tax = (subtotal * taxRate) / 100;
  return { discount, subtotal, tax, total: subtotal + tax };
}

function calcTotals(lines: Line[], productById: Map<string, Product>) {
  let subtotal = 0, discountSum = 0, tax = 0, total = 0;
  for (const l of lines) {
    const p = productById.get(l.productId);
    if (!p) continue;
    const c = calcLine(l, p.taxRate);
    subtotal += c.subtotal;
    discountSum += c.discount;
    tax += c.tax;
    total += c.total;
  }
  return { subtotal, discount: discountSum, tax, total };
}

let cardCounter = 2;

function blankCard(establishments: Establishment[]): ProformaCard {
  return {
    key: ++cardCounter,
    customerId: "",
    customerSearch: "",
    establishmentId: establishments[0]?.id ?? "",
    issueDate: dateInput(new Date()),
    validUntil: defaultValidUntil(),
    observation: "",
    useShared: true,
    lines: [],
    expanded: true,
  };
}

export function ProformaBatchEditor({
  currentUserName,
  customers,
  products,
  establishments,
}: {
  currentUserName: string;
  customers: Customer[];
  products: Product[];
  establishments: Establishment[];
}) {
  const router = useRouter();
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [sharedEstablishment, setSharedEstablishment] = useState(establishments[0]?.id ?? "");
  const [sharedPriceTier, setSharedPriceTier] = useState("PVP1");
  const [sharedLines, setSharedLines] = useState<Line[]>([]);
  const [sharedProductSearch, setSharedProductSearch] = useState("");
  const [sharedExpanded, setSharedExpanded] = useState(true);

  const [proformas, setProformas] = useState<ProformaCard[]>([
    { ...blankCard(establishments), key: 1, expanded: true },
    { ...blankCard(establishments), key: 2, expanded: false },
  ]);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [results, setResults] = useState<SaveResult[] | null>(null);

  function updateCard(key: number, patch: Partial<ProformaCard>) {
    setProformas((prev) => prev.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  }

  function removeCard(key: number) {
    setProformas((prev) => prev.filter((p) => p.key !== key));
  }

  function duplicateCard(source: ProformaCard) {
    const clone: ProformaCard = {
      ...source,
      key: ++cardCounter,
      expanded: true,
    };
    setProformas((prev) => {
      const idx = prev.findIndex((p) => p.key === source.key);
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  }

  function addSharedProduct(product: Product) {
    if (sharedLines.some((l) => l.productId === product.id)) return;
    const price =
      sharedPriceTier === "PVP2" ? (product.price2 ?? product.price)
        : sharedPriceTier === "PVP3" ? (product.price3 ?? product.price)
        : product.price;
    setSharedLines((prev) => [...prev, { productId: product.id, quantity: 1, unitPrice: price, discount: 0, observation: "" }]);
    setSharedProductSearch("");
  }

  function addProductToCard(key: number, product: Product, priceTier: string) {
    setProformas((prev) =>
      prev.map((p) => {
        if (p.key !== key) return p;
        if (p.lines.some((l) => l.productId === product.id)) return p;
        const price =
          priceTier === "PVP2" ? (product.price2 ?? product.price)
            : priceTier === "PVP3" ? (product.price3 ?? product.price)
            : product.price;
        return { ...p, lines: [...p.lines, { productId: product.id, quantity: 1, unitPrice: price, discount: 0, observation: "" }] };
      }),
    );
  }

  function getEffectiveLines(card: ProformaCard) {
    return card.useShared ? sharedLines : card.lines;
  }

  function getCustomer(id: string) {
    return customers.find((c) => c.id === id);
  }

  const sharedProductMatches = sharedProductSearch.trim()
    ? products.filter((p) => [p.name, p.code, p.description].some((v) => v?.toLowerCase().includes(sharedProductSearch.toLowerCase()))).slice(0, 8)
    : [];

  const sharedTotals = calcTotals(sharedLines, productById);

  const allValid = proformas.length > 0 && proformas.every((p) => getEffectiveLines(p).length > 0);

  async function saveAll() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const saveResults: SaveResult[] = [];
    for (const card of proformas) {
      const lines = getEffectiveLines(card);
      try {
        const res = await fetch("/api/basic/proformas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: card.customerId || undefined,
            establishmentId: (card.useShared ? sharedEstablishment : card.establishmentId) || undefined,
            issueDate: card.issueDate,
            validUntil: card.validUntil || undefined,
            observation: card.observation || undefined,
            items: lines.map((l) => ({
              productId: l.productId,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discount: l.discount,
              taxRate: productById.get(l.productId)?.taxRate ?? 0,
              observation: l.observation || undefined,
            })),
          }),
        });
        const data = (await res.json()) as { ok?: boolean; message?: string; proforma?: { id: string; number: string } };
        if (data.ok && data.proforma) {
          saveResults.push({ ok: true, id: data.proforma.id, number: data.proforma.number });
        } else {
          saveResults.push({ ok: false, error: data.message ?? "Error desconocido" });
        }
      } catch {
        saveResults.push({ ok: false, error: "Error de conexión" });
      }
    }
    setResults(saveResults);
    savingRef.current = false;
    setSaving(false);
  }

  if (results) {
    const success = results.filter((r) => r.ok);
    return (
      <div className="mx-auto max-w-xl space-y-6 py-10">
        <div className="rounded-2xl border bg-white p-6 text-center">
          <h2 className="text-2xl font-bold text-slate-900">
            {success.length} de {results.length} proformas guardadas
          </h2>
          <p className="mt-1 text-sm text-slate-500">Documento comercial · no tributario</p>
        </div>
        <div className="space-y-2">
          {results.map((r, i) => (
            <div
              key={i}
              className={`flex items-center justify-between rounded-xl border px-4 py-3 ${r.ok ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}`}
            >
              <div>
                <p className="font-medium text-sm">
                  {r.ok ? `${r.number}` : `Proforma #${i + 1}`}
                </p>
                {!r.ok && <p className="text-xs text-red-600">{r.error}</p>}
              </div>
              {r.ok && r.id && (
                <a
                  href={`/api/basic/proformas/${r.id}/pdf`}
                  target="_blank"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Descargar PDF
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="flex justify-center gap-3">
          {success.length > 1 && (
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                for (const r of success) {
                  if (r.id) window.open(`/api/basic/proformas/${r.id}/pdf`, "_blank");
                }
              }}
            >
              Abrir todos los PDF
            </Button>
          )}
          <Button
            className="rounded-xl bg-facturom-primary hover:bg-facturom-primary-soft"
            onClick={() => router.push(routes.facturacionProformas)}
          >
            Ir a la lista
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* ── Toolbar ────────────────────────────────────────── */}
      <header className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="outline" className="h-10 gap-2 rounded-xl px-4">
            <Link href={routes.facturacionProformas}>
              <BackGlyph size={18} />
              Volver
            </Link>
          </Button>
          <h1 className="text-xl font-bold tracking-tight">Proforma múltiple</h1>
        </div>
        <Button
          size="sm"
          className="h-10 gap-2 rounded-xl bg-facturom-primary px-5 hover:bg-facturom-primary-soft"
          disabled={saving || !allValid}
          onClick={saveAll}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <SaveAllGlyph size={18} className="text-white" />}
          {saving ? "Guardando..." : `Guardar ${proformas.length} proforma${proformas.length !== 1 ? "s" : ""}`}
        </Button>
      </header>

      <p className="text-xs text-slate-400">Responsable: {currentUserName}</p>

      {/* ── Shared detail ──────────────────────────────────── */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <button
          type="button"
          className="flex w-full items-center justify-between px-5 py-4"
          onClick={() => setSharedExpanded((v) => !v)}
        >
          <h2 className="font-semibold text-slate-900">Detalle compartido</h2>
          {sharedExpanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
        </button>
        {sharedExpanded && (
          <div className="border-t px-5 pb-5 pt-4 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs text-slate-500">
                Establecimiento
                <select className="h-9 rounded-lg border px-3 text-sm" value={sharedEstablishment} onChange={(e) => setSharedEstablishment(e.target.value)}>
                  <option value="">Sin establecimiento</option>
                  {establishments.map((est) => (
                    <option key={est.id} value={est.id}>{est.code} · {est.name}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-slate-500">
                Lista de precios
                <select className="h-9 rounded-lg border px-3 text-sm" value={sharedPriceTier} onChange={(e) => setSharedPriceTier(e.target.value)}>
                  <option value="PVP1">PVP 1</option>
                  <option value="PVP2">PVP 2</option>
                  <option value="PVP3">PVP 3</option>
                </select>
              </label>
            </div>

            <div className="relative">
              <Input
                value={sharedProductSearch}
                onChange={(e) => setSharedProductSearch(e.target.value)}
                placeholder="Buscar producto por código, nombre o descripción"
              />
              {sharedProductMatches.length > 0 && (
                <div className="absolute z-10 mt-1 w-full rounded-lg border bg-white shadow-lg">
                  {sharedProductMatches.map((p) => (
                    <button key={p.id} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => addSharedProduct(p)}>
                      <span>{p.code ? `${p.code} · ` : ""}{p.name}</span>
                      <span className="text-slate-400">{money(p.price)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {sharedLines.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-slate-500">
                      <th className="py-2">#</th>
                      <th>Producto</th>
                      <th className="w-20">Cant.</th>
                      <th className="w-24">Precio</th>
                      <th className="w-24">Desc. $</th>
                      <th className="text-right">Total</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {sharedLines.map((l, i) => {
                      const p = productById.get(l.productId);
                      if (!p) return null;
                      const c = calcLine(l, p.taxRate);
                      return (
                        <tr key={l.productId} className="border-b last:border-0">
                          <td className="py-2">{i + 1}</td>
                          <td>
                            <span className="font-medium">{p.name}</span>
                            {p.code && <span className="ml-1 text-xs text-slate-400">{p.code}</span>}
                          </td>
                          <td>
                            <Input
                              type="number" min={1} value={l.quantity} className="h-7 w-20"
                              onChange={(e) => setSharedLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x))}
                            />
                          </td>
                          <td>
                            <Input
                              type="number" min={0} step={0.01} value={l.unitPrice} className="h-7 w-24"
                              onChange={(e) => setSharedLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, unitPrice: Number(e.target.value) } : x))}
                            />
                          </td>
                          <td>
                            <Input
                              type="number" min={0} step={0.01} value={l.discount} className="h-7 w-24"
                              onChange={(e) => setSharedLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, discount: Number(e.target.value) } : x))}
                            />
                          </td>
                          <td className="text-right font-medium tabular-nums">{money(c.total)}</td>
                          <td>
                            <button className="text-red-400 hover:text-red-600" onClick={() => setSharedLines((prev) => prev.filter((x) => x.productId !== l.productId))}>
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="mt-2 flex justify-end gap-4 text-sm">
                  <span className="text-slate-500">Subtotal: {money(sharedTotals.subtotal)}</span>
                  <span className="text-slate-500">IVA: {money(sharedTotals.tax)}</span>
                  <span className="font-semibold">Total: {money(sharedTotals.total)}</span>
                </div>
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-slate-400">Agrega productos al detalle compartido.</p>
            )}
          </div>
        )}
      </section>

      {/* ── Proforma cards ─────────────────────────────────── */}
      <div className="space-y-3">
        {proformas.map((card, cardIndex) => {
          const lines = getEffectiveLines(card);
          const totals = calcTotals(lines, productById);
          const customer = getCustomer(card.customerId);
          const customerMatches = card.customerSearch.trim()
            ? customers.filter((c) =>
                [c.name, c.tradeName, c.identification, c.email].some(
                  (v) => v?.toLowerCase().includes(card.customerSearch.toLowerCase()),
                ),
              ).slice(0, 8)
            : [];

          return (
            <div key={card.key} className="rounded-2xl border border-slate-200 bg-white">
              {/* Card header */}
              <div className="flex items-center justify-between px-5 py-3">
                <button type="button" className="flex items-center gap-2" onClick={() => updateCard(card.key, { expanded: !card.expanded })}>
                  {card.expanded ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
                  <span className="font-semibold text-slate-900">Proforma #{cardIndex + 1}</span>
                </button>
                {!card.expanded && (
                  <span className="text-sm text-slate-500">
                    {customer?.name ?? "Sin cliente"} · {money(totals.total)}
                  </span>
                )}
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => duplicateCard(card)}>
                    <DuplicateGlyph size={14} /> Duplicar
                  </Button>
                  {proformas.length > 1 && (
                    <Button variant="ghost" size="sm" className="h-8 text-xs text-red-500 hover:text-red-700" onClick={() => removeCard(card.key)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Card body */}
              {card.expanded && (
                <div className="border-t px-5 pb-5 pt-4 space-y-4">
                  {/* Customer */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-slate-500">Cliente</label>
                    <div className="relative">
                      <Input
                        value={card.customerSearch}
                        onChange={(e) => updateCard(card.key, { customerSearch: e.target.value })}
                        placeholder="Buscar por nombre, cédula, RUC o teléfono"
                      />
                      {customerMatches.length > 0 && (
                        <div className="absolute z-10 mt-1 w-full rounded-lg border bg-white shadow-lg max-h-48 overflow-y-auto">
                          {customerMatches.map((c) => (
                            <button key={c.id} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => updateCard(card.key, { customerId: c.id, customerSearch: "" })}>
                              <span className="font-medium">{c.name}</span>
                              <span className="ml-2 text-slate-400">{c.identification}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {customer ? (
                      <div className="flex items-start justify-between rounded-lg bg-slate-50 p-3 text-sm">
                        <div>
                          <p className="font-medium">{customer.name}</p>
                          <p className="text-xs text-slate-500">
                            {customer.identification ?? "Sin ID"}
                            {customer.phone ? ` · ${customer.phone}` : ""}
                            {customer.email ? ` · ${customer.email}` : ""}
                          </p>
                          {customer.address && <p className="text-xs text-slate-400">{customer.address}</p>}
                        </div>
                        <button className="text-xs text-red-500" onClick={() => updateCard(card.key, { customerId: "" })}>
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">Consumidor Final · 9999999999999</p>
                    )}
                  </div>

                  {/* Dates & observation */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="grid gap-1 text-xs text-slate-500">
                      Fecha de emisión
                      <Input type="date" value={card.issueDate} onChange={(e) => updateCard(card.key, { issueDate: e.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs text-slate-500">
                      Válida hasta
                      <Input type="date" value={card.validUntil} onChange={(e) => updateCard(card.key, { validUntil: e.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs text-slate-500">
                      Observación
                      <Input value={card.observation} onChange={(e) => updateCard(card.key, { observation: e.target.value })} />
                    </label>
                  </div>

                  {/* Shared/custom toggle */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${card.useShared ? "border-[#FF0099] bg-[#FF0099]/5 text-[#FF0099]" : "border-slate-200 text-slate-500"}`}
                      onClick={() => updateCard(card.key, { useShared: true })}
                    >
                      Usar detalle compartido
                    </button>
                    <button
                      type="button"
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${!card.useShared ? "border-[#FF0099] bg-[#FF0099]/5 text-[#FF0099]" : "border-slate-200 text-slate-500"}`}
                      onClick={() => {
                        if (card.useShared && card.lines.length === 0) {
                          updateCard(card.key, { useShared: false, lines: sharedLines.map((l) => ({ ...l })) });
                        } else {
                          updateCard(card.key, { useShared: false });
                        }
                      }}
                    >
                      Personalizar detalle
                    </button>
                  </div>

                  {/* Custom product lines */}
                  {!card.useShared && (
                    <CardProductLines
                      lines={card.lines}
                      products={products}
                      productById={productById}
                      onAddProduct={(p) => addProductToCard(card.key, p, sharedPriceTier)}
                      onUpdateLines={(fn) => setProformas((prev) => prev.map((p) => p.key === card.key ? { ...p, lines: fn(p.lines) } : p))}
                    />
                  )}

                  {/* Totals */}
                  <div className="flex flex-wrap gap-4 rounded-lg bg-slate-50 p-3 text-sm">
                    <span className="text-slate-500">Subtotal: <span className="font-medium text-slate-700">{money(totals.subtotal)}</span></span>
                    <span className="text-slate-500">Descuento: <span className="font-medium text-slate-700">{money(totals.discount)}</span></span>
                    <span className="text-slate-500">IVA: <span className="font-medium text-slate-700">{money(totals.tax)}</span></span>
                    <span className="font-bold text-slate-900">Total: {money(totals.total)}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Add button ─────────────────────────────────────── */}
      <div className="flex justify-center">
        <Button
          variant="outline"
          className="h-10 gap-2 rounded-xl"
          onClick={() => setProformas((prev) => [...prev, blankCard(establishments)])}
        >
          <AddProformaGlyph size={18} />
          Agregar proforma
        </Button>
      </div>
    </div>
  );
}

function CardProductLines({
  lines,
  products,
  productById,
  onAddProduct,
  onUpdateLines,
}: {
  lines: Line[];
  products: Product[];
  productById: Map<string, Product>;
  onAddProduct: (p: Product) => void;
  onUpdateLines: (fn: (prev: Line[]) => Line[]) => void;
}) {
  const [search, setSearch] = useState("");
  const matches = search.trim()
    ? products.filter((p) => [p.name, p.code, p.description].some((v) => v?.toLowerCase().includes(search.toLowerCase()))).slice(0, 8)
    : [];

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar producto para agregar" />
        {matches.length > 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-lg border bg-white shadow-lg">
            {matches.map((p) => (
              <button key={p.id} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { onAddProduct(p); setSearch(""); }}>
                <span>{p.code ? `${p.code} · ` : ""}{p.name}</span>
                <span className="text-slate-400">{money(p.price)}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {lines.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-500">
                <th className="py-2">#</th>
                <th>Producto</th>
                <th className="w-20">Cant.</th>
                <th className="w-24">Precio</th>
                <th className="w-24">Desc. $</th>
                <th className="text-right">Total</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const p = productById.get(l.productId);
                if (!p) return null;
                const c = calcLine(l, p.taxRate);
                return (
                  <tr key={l.productId} className="border-b last:border-0">
                    <td className="py-2">{i + 1}</td>
                    <td><span className="font-medium">{p.name}</span></td>
                    <td>
                      <Input type="number" min={1} value={l.quantity} className="h-7 w-20" onChange={(e) => onUpdateLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x))} />
                    </td>
                    <td>
                      <Input type="number" min={0} step={0.01} value={l.unitPrice} className="h-7 w-24" onChange={(e) => onUpdateLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, unitPrice: Number(e.target.value) } : x))} />
                    </td>
                    <td>
                      <Input type="number" min={0} step={0.01} value={l.discount} className="h-7 w-24" onChange={(e) => onUpdateLines((prev) => prev.map((x) => x.productId === l.productId ? { ...x, discount: Number(e.target.value) } : x))} />
                    </td>
                    <td className="text-right font-medium tabular-nums">{money(c.total)}</td>
                    <td>
                      <button className="text-red-400 hover:text-red-600" onClick={() => onUpdateLines((prev) => prev.filter((x) => x.productId !== l.productId))}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {lines.length === 0 && (
        <p className="py-3 text-center text-xs text-slate-400">Busca un producto para personalizar el detalle.</p>
      )}
    </div>
  );
}
