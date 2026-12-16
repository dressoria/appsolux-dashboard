// Shared by the request boundary and authenticated tenant resolution. Default deny.
export const SUPPORT_COOKIE = "facturom_support";
export function supportRouteScope(path: string, method: string): string | null {
  if (path === "/support/exit") return "session";
  if (path.startsWith("/api/admin/support-sessions")) return "session";
  if (/^\/(sign-in|sign-out|logout|api\/auth)(\/|$)/.test(path)) return "session";
  const read = method === "GET" || method === "HEAD";
  if (path === "/api/v1/openapi") return read ? "session" : null;
  if (/^\/api\/inventory\/products(?:\/|$)/.test(path)) return "products";
  if (/^\/api\/basic\/products(?:\/|$)/.test(path)) return read ? "products" : null;
  if (/^\/api\/inventory\/(categories|brands|units)(?:\/|$)/.test(path)) return "products";
  if (/^\/api\/inventory\/warehouses(?:\/|$)/.test(path)) return "warehouses";
  if (/^\/api\/inventory\/(stock|movements|kardex|valuation)(?:\/|$)/.test(path)) return read ? "inventory" : null;
  if (/^\/api\/inventory\/(adjustments|physical-counts|transfers)(?:\/|$)/.test(path)) return "inventory";
  if (/^\/api\/basic\/customers(?:\/|$)/.test(path) && !path.endsWith("/commercial-terms")) return "customers";
  if (/^\/api\/basic\/suppliers(?:\/|$)/.test(path)) return "suppliers";
  if (/^\/api\/inventory\/settings(?:\/|$)/.test(path)) return read ? "configuration" : null;
  if (path === "/api/business-settings" || path === "/api/business-settings/logo") return read ? "configuration" : null;
  if (read && /^\/facturacion\/products(?:\/|$)/.test(path)) return "products";
  if (read && /^\/facturacion\/customers(?:\/|$)/.test(path)) return "customers";
  if (read && /^\/facturacion\/suppliers(?:\/|$)/.test(path)) return "suppliers";
  if (read && /^\/facturacion\/inventory\/warehouses(?:\/|$)/.test(path)) return "warehouses";
  if (read && /^\/facturacion\/inventory\/(stock|movements|kardex|valuation|adjustments|transfers|physical-counts)(?:\/|$)/.test(path)) return "inventory";
  if (read && /^\/facturacion\/inventory\/settings(?:\/|$)/.test(path)) return "products";
  return null;
}
export function canSupportRequest(scopes: readonly string[], path: string, method: string) {
  const scope = supportRouteScope(path, method);
  if (scope === "session") return true;
  if (!scope || (method === "DELETE" && !path.startsWith("/api/admin/support-sessions"))) return false;
  if (["GET", "HEAD"].includes(method) && scopes.includes("troubleshooting") && ["products", "inventory", "customers", "suppliers", "warehouses"].includes(scope)) return true;
  return scopes.includes(scope) || (scope === "products" && scopes.includes("inventory"));
}

export function hasSupportOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { const parsed = new URL(origin); return ["https:", "http:"].includes(parsed.protocol) && parsed.host === (request.headers.get("host") ?? new URL(request.url).host); } catch { return false; }
}
