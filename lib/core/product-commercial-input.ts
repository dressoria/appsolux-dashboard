// Optional, company-authored commercial content. No generated health claims.
export const PRICE_LEVELS = ["price", "price2", "price3", "price4"] as const;
export const IMAGE_CATEGORIES = ["FRONT", "BACK", "INGREDIENTS", "BENEFITS", "ADVERTISING", "OTHER"] as const;
export const COMMERCIAL_TEXT_FIELDS = ["commercialName", "commercialDescription", "benefits", "composition", "usageInstructions", "precautions"] as const;
export function normalizeCommercialProduct(data: Record<string, unknown>) {
  const optionalText = (key: string) => {
    const value = data[key];
    if (value == null || value === "") return null;
    if (typeof value !== "string" || value.length > 20000) throw new Error(`Texto comercial inválido: ${key}.`);
    return value.trim() || null;
  };
  const list = (key: string, levels = false) => {
    const value = data[key] ?? [];
    if (!Array.isArray(value) || value.length > 100 || value.some(v => typeof v !== "string" || v.length > 200 || (levels && !(PRICE_LEVELS as readonly string[]).includes(v)))) throw new Error(`Lista comercial inválida: ${key}.`);
    return [...new Set(value.map(v => levels ? v : v.trim().toLowerCase()).filter(Boolean))];
  };
  const flag = (key: string) => {
    if (data[key] == null) return null;
    if (typeof data[key] !== "boolean") throw new Error(`Canal inválido: ${key}.`);
    return data[key] as boolean;
  };
  const minimum = data.wholesaleMinimum == null || data.wholesaleMinimum === "" ? null : Number(data.wholesaleMinimum);
  if (minimum != null && (!Number.isFinite(minimum) || minimum <= 0 || minimum > 99999999 || Math.abs(Math.round(minimum * 10000) - minimum * 10000) > 0.000001)) throw new Error("Cantidad mínima mayorista inválida.");
  return {
    commercialName: optionalText("commercialName"), commercialDescription: optionalText("commercialDescription"),
    benefits: optionalText("benefits"), composition: optionalText("composition"), usageInstructions: optionalText("usageInstructions"), precautions: optionalText("precautions"),
    searchAliases: list("searchAliases"), wholesaleEnabled: flag("wholesaleEnabled"), retailEnabled: flag("retailEnabled"),
    wholesaleMinimum: minimum, wholesalePriceLevels: list("wholesalePriceLevels", true), retailPriceLevels: list("retailPriceLevels", true),
  };
}
