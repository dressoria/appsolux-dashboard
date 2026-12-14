"use client";
import { Input } from "@/components/ui/input";
import { COMMERCIAL_TEXT_FIELDS, PRICE_LEVELS } from "@/lib/core/product-commercial-input";
const labels: Record<string, string> = { commercialName: "Nombre comercial", commercialDescription: "Descripción comercial ampliada", benefits: "Beneficios autorizados", composition: "Ingredientes o composición", usageInstructions: "Modo de uso o consumo", precautions: "Precauciones y contraindicaciones" };
export function ProductCommercialFields({ value, change }: { value: Record<string, unknown>; change: (key: string, value: unknown) => void }) {
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">Información opcional administrada por tu empresa. Publica únicamente beneficios y afirmaciones que hayas autorizado. La descripción general y la información adicional se conservan en sus secciones actuales.</p>
    {COMMERCIAL_TEXT_FIELDS.map(key => <div key={key}><label htmlFor={`catalog-${key}`} className="text-sm font-medium">{labels[key]}</label>{key === "commercialName" ? <Input id={`catalog-${key}`} value={String(value[key] ?? "")} onChange={e => change(key, e.target.value)} /> : <textarea id={`catalog-${key}`} maxLength={20000} className="w-full rounded-md border p-2 text-sm" value={String(value[key] ?? "")} onChange={e => change(key, e.target.value)} />}</div>)}
    <div><label htmlFor="catalog-aliases" className="text-sm font-medium">Alias de búsqueda (separados por comas)</label><Input id="catalog-aliases" value={String(value.aliasText ?? "")} onChange={e => { change("aliasText", e.target.value); change("searchAliases", e.target.value.split(",").map(v => v.trim()).filter(Boolean)); }} /></div>
    {(["wholesale", "retail"] as const).map(channel => <fieldset className="rounded-md border p-4 space-y-3" key={channel}><legend className="px-1 text-sm font-medium">{channel === "wholesale" ? "Mayorista" : "Minorista"}</legend>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value[`${channel}Enabled`] === true} onChange={e => change(`${channel}Enabled`, e.target.checked)} />Habilitar venta {channel === "wholesale" ? "mayorista" : "minorista"}</label>
      {channel === "wholesale" && <div><label htmlFor="catalog-minimum" className="text-sm">Cantidad mínima mayorista</label><Input id="catalog-minimum" type="number" min="0.0001" step="0.0001" value={String(value.wholesaleMinimum ?? "")} onChange={e => change("wholesaleMinimum", e.target.value)} /></div>}
      <p className="text-sm text-muted-foreground">Niveles de precio autorizados para este canal</p><div className="flex flex-wrap gap-4">{PRICE_LEVELS.map((level, index) => <label key={level} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={((value[`${channel}PriceLevels`] ?? []) as string[]).includes(level)} onChange={e => { const current = (value[`${channel}PriceLevels`] ?? []) as string[]; change(`${channel}PriceLevels`, e.target.checked ? [...current, level] : current.filter(v => v !== level)); }} />{["A - Público", "B - Distribuidor", "C - Mayorista", "D - Tarjeta"][index]}</label>)}</div>
    </fieldset>)}
  </div>;
}
