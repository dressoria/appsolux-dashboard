import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedJson } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";

import { confirmProductImport, type ProductImportPreviewRow } from "@/lib/core/product-import";
async function POSTHandler(request: Request) {
  try { const { user, tenant } = await importActor("products");
    const body = await boundedJson(request), mode = parseImportMode(body.importMode);
    if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 2000) throw new Error("Envía entre 1 y 2000 filas.");
    const rows = body.rows as ProductImportPreviewRow[];
    if (body.overwriteBlanks !== undefined && typeof body.overwriteBlanks !== "boolean" || body.applyInitialStock !== undefined && typeof body.applyInitialStock !== "boolean") throw new Error("Opciones de importación inválidas.");
    const result = await confirmProductImport(tenant.id, rows, user.id, mode, { overwriteBlanks: body.overwriteBlanks === true, applyInitialStock: body.applyInitialStock === true, supportSessionId: user.supportSession?.id, supportScopes: user.supportSession?.scope });
    return Response.json({ ok: true, ...result });
  } catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
