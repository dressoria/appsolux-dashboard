import { withSupportAudit } from "@/lib/core/support-route-audit";
import { productErrorResponse } from "@/lib/core/inventory-product-errors";
import { ProductInputError } from "@/lib/core/inventory-product-input";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { getProducts } from "@/lib/core/inventory-products";
import { createCatalogProduct } from "@/lib/core/quick-product";
import { hasPermission } from "@/lib/auth/permissions";
import { boundedJson } from "@/lib/core/tabular-file";

async function GETHandler(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ code: "AUTH_REQUIRED", message: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);

  const url = req.nextUrl;
  const filters = {
    q: url.searchParams.get("q") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    categoryId: url.searchParams.get("categoryId") ?? undefined,
    brandId: url.searchParams.get("brandId") ?? undefined,
    warehouseId: url.searchParams.get("warehouseId") ?? undefined,
    isActive: url.searchParams.has("isActive") ? url.searchParams.get("isActive") === "true" : undefined,
    stockFilter: (url.searchParams.get("stockFilter") as "all" | "in_stock" | "out_of_stock" | "low_stock") ?? undefined,
    skip: url.searchParams.has("skip") ? Number(url.searchParams.get("skip")) : 0,
    take: url.searchParams.has("take") ? Number(url.searchParams.get("take")) : 50,
  };

  const result = await getProducts(tenant.id, filters);
  return NextResponse.json(result);
}

async function POSTHandler(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ code: "AUTH_REQUIRED", message: "Sesión requerida." }, { status: 401 });
  const tenant = await getCurrentTenant(user);

  try {
    if (!hasPermission(user, "erp:manage")) throw new ProductInputError("Permisos insuficientes.", undefined, "FORBIDDEN", 403);
    const body = await boundedJson(req, 131072);
    const product = await createCatalogProduct(tenant.id, user.id, body, req.headers.get("Idempotency-Key") ?? undefined, user.supportSession);
    return NextResponse.json(product, { status: 201 });
  } catch (error) {
    const result = productErrorResponse(error);
    return NextResponse.json(result.body, { status: result.status });
  }
}

export const GET = withSupportAudit(GETHandler);
export const POST = withSupportAudit(POSTHandler);
