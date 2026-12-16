import { existingPeopleImportKeys } from "@/lib/core/customer-import";
import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedJson } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";
import { getPrismaClient } from "@/lib/db/prisma";
import { processSupplierImportRows, type SupplierImportRow } from "@/lib/core/supplier-import";
async function POSTHandler(request: Request) {
  try { const { tenant } = await importActor("suppliers"); const body = await boundedJson(request);
    if (!Array.isArray(body.rows) || !body.rows.length || body.rows.length > 2000) throw new Error("Envía entre 1 y 2000 filas.");
    const rows = body.rows as { data: SupplierImportRow; selectedForImport: boolean; status: string; providedFields?: string[] }[];
    const existing = await getPrismaClient().lightweightSupplier.findMany({ where: { tenantId: tenant.id }, select: { identification: true, name: true } });
    const result = processSupplierImportRows(rows.map(row => row.data), existingPeopleImportKeys(existing), parseImportMode(body.importMode));
    result.rows.forEach((row, i) => { row.providedFields = rows[i].providedFields ?? Object.keys(rows[i].data); if (rows[i].status === "EXCLUDED" || !rows[i].selectedForImport) { row.selectedForImport = false; row.status = "EXCLUDED"; } });
    return Response.json(result);
  } catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
