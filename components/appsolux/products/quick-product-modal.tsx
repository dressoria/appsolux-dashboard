"use client";

import { useState, useTransition, useRef, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X, Loader2, Package, Zap } from "lucide-react";
import {
  PRODUCT_TAX_OPTIONS,
  productPriceCalculation,
} from "@/lib/core/inventory-product-input";

export type QuickProductResult = {
  id: string;
  name: string;
  primaryCode: string | null;
  auxiliaryCode: string | null;
  description: string | null;
  price: number;
  price2: number | null;
  price3: number | null;
  cost: number | null;
  stock: number;
  taxRate: number;
  taxCategory: string | null;
  trackInventory: boolean;
  type: string;
  barcode: string | null;
};

type QuickProductModalProps = {
  open: boolean;
  onClose: () => void;
  onProductCreated: (product: QuickProductResult) => void;
  initialSearch?: string;
  warehouses?: Array<{ id: string; name: string; isDefault?: boolean }>;
  categories?: Array<{ id: string; name: string }>;
};

type ProductType = "PRODUCT" | "SERVICE";


export function QuickProductModal(props: QuickProductModalProps) {
  if (!props.open) return null;
  return <QuickProductModalInner {...props} />;
}

function QuickProductModalInner({
  onClose,
  onProductCreated,
  initialSearch,
  warehouses = [],
  categories = [],
}: QuickProductModalProps) {
  const [name, setName] = useState(initialSearch ?? "");
  const [type, setType] = useState<ProductType>("PRODUCT");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [unitId, setUnitId] = useState("");
  const [units, setUnits] = useState<Array<{ id: string; name: string }>>([]);
  const [catalogCategories, setCatalogCategories] = useState(categories);
  const [catalogWarehouses, setCatalogWarehouses] = useState(warehouses);
  const requestKey = useRef<string | null>(null);
  const [categoryId, setCategoryId] = useState("");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
  const [taxValue, setTaxValue] = useState("15");
  const [trackInventory, setTrackInventory] = useState(true);
  const [initialStock, setInitialStock] = useState("");
  const [warehouseId, setWarehouseId] = useState(
    warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? "",
  );
  const [description, setDescription] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.all(["categories", "units", "warehouses"].map(async key => {
      const response = await fetch(`/api/inventory/${key}`); if (!response.ok) return;
      const data: unknown = await response.json(); if (!active || !Array.isArray(data)) return;
      if (key === "categories") setCatalogCategories(data);
      if (key === "units") setUnits(data);
      if (key === "warehouses") { setCatalogWarehouses(data); const preferred = data.find(w => w.isDefault) ?? data[0]; if (preferred) setWarehouseId(preferred.id); }
    })).catch(() => undefined);
    const timer = setTimeout(() => nameRef.current?.focus(), 50);
    return () => { active = false; clearTimeout(timer); };
  }, []);

  const priceCalc = useCallback(() => {
    const p = Number(price) || 0;
    const c = Number(cost) || 0;
    const taxOpt = PRODUCT_TAX_OPTIONS.find((o) => o.value === taxValue);
    const rate = taxOpt?.taxRate ?? 0;
    return productPriceCalculation(p, c, rate);
  }, [price, cost, taxValue]);

  function handleSubmit() {
    setError(null);
    setFieldError(null);

    if (!name.trim()) {
      setFieldError("El nombre es obligatorio.");
      return;
    }
    const p = Number(price);
    if (!price || isNaN(p) || p < 0) {
      setFieldError("Ingresa un precio válido.");
      return;
    }

    if (submitRef.current) return;
    submitRef.current = true;

    if (!requestKey.current) requestKey.current = crypto.randomUUID();
    const idempotencyKey = requestKey.current;

    startTransition(async () => {
      try {
        const taxOpt = PRODUCT_TAX_OPTIONS.find((o) => o.value === taxValue);

        const body: Record<string, unknown> = {
          name: name.trim(),
          type,
          primaryCode: sku.trim() || undefined,
          barcode: barcode.trim() || undefined,
          categoryId: categoryId || undefined,
          unitId: unitId || undefined,
          defaultWarehouseId: type === "PRODUCT" ? warehouseId || undefined : undefined,
          price: Number(price) || 0,
          cost: Number(cost) || 0,
          taxRate: taxOpt?.taxRate ?? 0,
          taxCategory: taxOpt?.taxCategory ?? "TAXABLE",
          description: description.trim() || undefined,
          trackInventory: type === "SERVICE" ? false : trackInventory,
          isActive: true,
        };

        if (
          type !== "SERVICE" &&
          trackInventory &&
          Number(initialStock) > 0 &&
          warehouseId
        ) {
          body.initialStock = Number(initialStock);
          body.initialWarehouseId = warehouseId;
        }

        const res = await fetch("/api/inventory/products", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
          body: JSON.stringify(body),
        });

        const data = await res.json();

        if (!res.ok) {
          setError(
            data.message ?? data.error ?? "Error al crear el producto.",
          );
          submitRef.current = false;
          return;
        }

        const product: QuickProductResult = {
          id: data.id,
          name: data.name,
          primaryCode: data.primaryCode ?? null,
          auxiliaryCode: data.auxiliaryCode ?? null,
          description: data.description ?? null,
          price: Number(data.price),
          price2: data.price2 ? Number(data.price2) : null,
          price3: data.price3 ? Number(data.price3) : null,
          cost: data.cost ? Number(data.cost) : null,
          stock: Number(data.stock ?? 0),
          taxRate: Number(data.taxRate ?? 0),
          taxCategory: data.taxCategory ?? null,
          trackInventory: data.trackInventory ?? true,
          type: data.type ?? "PRODUCT",
          barcode: data.barcode ?? null,
        };

        onProductCreated(product);
        onClose();
      } catch {
        setError("Error de conexión al crear el producto.");
        submitRef.current = false;
      }
    });
  }

  const calc = priceCalc();
  const showStockFields = type !== "SERVICE" && trackInventory;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div role="dialog" aria-modal="true" aria-label="Crear producto o servicio" className="relative mx-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#FF0099]" />
            <h2 className="text-lg font-semibold">Crear producto rápido</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Cerrar creación de producto"
            className="rounded p-1 text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Type */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setType("PRODUCT")}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                type === "PRODUCT"
                  ? "border-[#FF0099] bg-blue-50 text-[#FF0099]"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              <Package className="h-4 w-4" />
              Producto
            </button>
            <button
              type="button"
              onClick={() => {
                setType("SERVICE");
                setTrackInventory(false);
              }}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                type === "SERVICE"
                  ? "border-[#FF0099] bg-blue-50 text-[#FF0099]"
                  : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}
            >
              Servicio
            </button>
          </div>

          {/* Name */}
          <div>
            <Label className="text-sm font-medium">Nombre *</Label>
            <Input
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del producto o servicio"
              className="mt-1"
            />
          </div>

          {/* SKU + Barcode */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm font-medium">SKU / Código</Label>
              <Input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Código principal"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Código de barras</Label>
              <Input
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="EAN / UPC"
                className="mt-1"
              />
            </div>
          </div>

          {/* Category */}
          {catalogCategories.length > 0 && (
            <div>
              <Label className="text-sm font-medium">Categoría</Label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Sin categoría</option>
                {catalogCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <label className="block text-sm">Unidad<select aria-label="Unidad" className="mt-1 w-full rounded-md border p-2" value={unitId} onChange={event => setUnitId(event.target.value)}><option value="">Sin unidad</option>{units.map(unit => <option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
          {/* Price + Cost + Tax */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-sm font-medium">Precio *</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">Costo</Label>
              <Input
                type="number"
                step="0.01"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0.00"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm font-medium">IVA</Label>
              <select
                value={taxValue}
                onChange={(e) => setTaxValue(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
              >
                {PRODUCT_TAX_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Price calculation summary */}
          {Number(price) > 0 && (
            <div className="flex gap-4 rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
              <span>PVP con IVA: ${calc.withTax.toFixed(2)}</span>
              {Number(cost) > 0 && (
                <>
                  <span>Ganancia: ${calc.gain.toFixed(2)}</span>
                  <span>Margen: {calc.margin.toFixed(1)}%</span>
                </>
              )}
            </div>
          )}

          {/* Inventory toggle */}
          {type !== "SERVICE" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={trackInventory}
                onChange={(e) => setTrackInventory(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              Controlar inventario
            </label>
          )}

          {/* Initial stock */}
          {showStockFields && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm font-medium">Stock inicial</Label>
                <Input
                  type="number"
                  min="0"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  placeholder="0"
                  className="mt-1"
                />
              </div>
              {catalogWarehouses.length > 0 && (
                <div>
                  <Label className="text-sm font-medium">Bodega</Label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="mt-1 w-full rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
                  >
                    {catalogWarehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Description (optional) */}
          <div>
            <Label className="text-sm font-medium">Descripción</Label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción opcional"
              className="mt-1"
            />
          </div>

          {/* Errors */}
          {(error || fieldError) && (
            <p className="text-sm font-medium text-red-600">
              {error ?? fieldError}
            </p>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={isPending}
              className="flex-1 bg-[#FF0099] text-white hover:bg-[#FF0099]/90"
            >
              {isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Zap className="mr-1.5 h-4 w-4" />
              )}
              Guardar y añadir a la venta
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
