import "@/lib/security/server-only";
import type { ApiActor } from "./auth";
import { ApiError } from "./errors";
import { imageDto, listProductImages } from "@/lib/core/product-images";
import { PRICE_LEVELS } from "@/lib/core/product-commercial-input";
export async function commercialProductDto(actor: ApiActor, product: Record<string, unknown>, query: URLSearchParams) {
  const output = { ...product };
  delete output.imageStorageKey;
  const channel = query.get("channel");
  if (channel && channel !== "wholesale" && channel !== "retail") throw new ApiError(400, "INVALID_CHANNEL", "Canal inválido.");
  const levels = channel ? (product[`${channel}Enabled`] === true ? product[`${channel}PriceLevels`] as string[] : []) : [...PRICE_LEVELS];
  // The existing products:read scope keeps access to existing four price levels.
  // Channel requests expose only the levels the company explicitly selected.
  if (channel) for (const level of PRICE_LEVELS) if (!levels.includes(level)) delete output[level];
  output.authorizedPrices = Object.fromEntries(levels.filter(l => product[l] != null).map(l => [l, product[l]]));
  if (actor.scopes.includes("products:images:read")) output.images = (await listProductImages(actor.tenant.id, String(product.id), true)).map(i => imageDto(i, true));
  return output;
}
const terms = ["dispatchWithoutAdvance", "prepaymentRequired", "creditTermsDays", "creditLimit", "commercialBlocked"];
export function customerTermsDto(actor: ApiActor, customer: Record<string, unknown>) {
  const result = { ...customer };
  if (customer.customer && typeof customer.customer === "object") result.customer = customerTermsDto(actor, customer.customer as Record<string, unknown>);
  if (!actor.scopes.includes("customers:terms:read")) for (const field of terms) delete result[field];
  return result;
}
