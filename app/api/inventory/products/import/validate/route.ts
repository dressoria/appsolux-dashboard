import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedJson } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";

import { revalidateProductRows, loadProductImportContext, type ProductImportPreviewRow } from "@/lib/core/product-import";
async function POSTHandler(request: Request) {
  try { const { tenant } = await importActor("products");
    const body = await boundedJson(request), mode = parseImportMode(body.importMode);
    if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 2000) throw new Error("Envía entre 1 y 2000 filas.");
    const rows = body.rows as ProductImportPreviewRow[];
    const result = revalidateProductRows(rows, await loadProductImportContext(tenant.id), mode);
    return Response.json(result);
  } catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
