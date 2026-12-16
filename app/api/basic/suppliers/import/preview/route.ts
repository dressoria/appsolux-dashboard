import { existingPeopleImportKeys } from "@/lib/core/customer-import";
import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { boundedForm } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";
import { getPrismaClient } from "@/lib/db/prisma";
import { readSupplierImport, processSupplierImportRows } from "@/lib/core/supplier-import";
async function POSTHandler(request: Request) {
  try {
    const { tenant } = await importActor("suppliers");
    const form = await boundedForm(request), file = form.get("file"), mode = parseImportMode(form.get("importMode"));
    if (!(file instanceof File)) throw new Error("Selecciona un archivo.");
    const rows = await readSupplierImport(file);
    if (!rows.length) throw new Error("La plantilla no contiene registros.");
    const existing = await getPrismaClient().lightweightSupplier.findMany({ where: { tenantId: tenant.id }, select: { identification: true, name: true } });
    const ids = existingPeopleImportKeys(existing);
    return Response.json(processSupplierImportRows(rows, ids, mode));
  } catch (error) { return importErrorResponse(error); }
}

export const POST = withSupportAudit(POSTHandler);
