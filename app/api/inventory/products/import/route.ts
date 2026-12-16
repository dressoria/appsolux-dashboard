import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor } from "@/lib/core/import-http";
import { boundedJson, boundedForm } from "@/lib/core/tabular-file";
import { NextRequest, NextResponse } from "next/server";


import { previewImport, confirmImport } from "@/lib/core/inventory-import";
import { readProductImportFile } from "@/lib/core/inventory-import-file";
import { productErrorResponse } from "@/lib/core/inventory-product-errors";
import { ProductInputError } from "@/lib/core/inventory-product-input";

async function POSTHandler(req: NextRequest) {
  const { user, tenant } = await importActor("products");
  try {
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const form = await boundedForm(req);
      const file = form.get("file");
      if (!(file instanceof File)) throw new ProductInputError("Archivo requerido.");
      const rows = await readProductImportFile(file);
      const preview = await previewImport(tenant.id, rows);
      return NextResponse.json({ ...preview, rows });
    }
    const body = await boundedJson(req);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ProductInputError("Datos de importación inválidos.");
    const { action, rows } = body;
    if (!Array.isArray(rows)) throw new ProductInputError("Filas requeridas.");
    if (action !== "preview" && action !== "confirm") throw new ProductInputError("Acción inválida.");
    return NextResponse.json(action === "confirm" ? await confirmImport(tenant.id, rows, user.id) : await previewImport(tenant.id, rows));
  } catch (error) {
    const result = productErrorResponse(error);
    return NextResponse.json(result.body, { status: result.status });
  }
}

export const POST = withSupportAudit(POSTHandler);
