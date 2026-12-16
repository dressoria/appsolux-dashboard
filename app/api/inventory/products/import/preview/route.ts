import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedForm } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";
import { readProductImportFileV2 } from "@/lib/core/inventory-import-file";
import { processProductImportRows, loadProductImportContext } from "@/lib/core/product-import";
async function POSTHandler(request: Request) {
  try { const { tenant } = await importActor("products");
    const form = await boundedForm(request), file = form.get("file"), mode = parseImportMode(form.get("importMode"));
    if (!(file instanceof File)) throw new Error("Selecciona un archivo.");
    const rows = await readProductImportFileV2(file);
    const result = processProductImportRows(rows, await loadProductImportContext(tenant.id), mode);
    return Response.json(result);
  } catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
