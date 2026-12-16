import ExcelJS from "exceljs";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { ACCOUNT_IMPORT_COLUMNS, readAccountsFile, confirmAccountsFile } from "@/lib/core/accounting-import";
import { boundedJson, boundedForm } from "@/lib/core/tabular-file";
import { parseImportMode } from "@/lib/core/import-export-contracts";
import { importErrorResponse } from "@/lib/core/import-http";
async function context(write: boolean) {
  const user = await getCurrentUser(); if (!user || !hasPermission(user, write ? "erp:manage" : "erp:read")) return null;
  const tenant = await getCurrentTenant(user); const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) throw new Error("El plan no permite importar cuentas contables.");
  if (write) await requireTenantOperationalAccess(tenant.id);
  return { user, tenant };
}
export async function GET() {
  if (!await context(false)) return Response.json({ message: "Permiso requerido." }, { status: 403 });
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet("Cuentas"); sheet.addRow([...ACCOUNT_IMPORT_COLUMNS]);
  return new Response(new Uint8Array(await workbook.xlsx.writeBuffer()), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="cuentas.xlsx"' } });
}
export async function POST(request: Request) {
  try {
    const actor = await context(true); if (!actor) return Response.json({ message: "Permiso requerido." }, { status: 403 });
    const plan = await getActivePlan(actor.tenant.id); if (!plan) throw new Error("No hay un plan contable activo.");
    let rows: Record<string, unknown>[], mode: ReturnType<typeof parseImportMode>, preview = false;
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) { const form = await boundedForm(request), file = form.get("file"); if (!(file instanceof File)) throw new Error("Selecciona un archivo."); rows = await readAccountsFile(file); mode = parseImportMode(form.get("importMode")); preview = true; }
    else { const body = await boundedJson(request); if (!Array.isArray(body.rows)) throw new Error("Filas requeridas."); rows = body.rows; mode = parseImportMode(body.importMode); preview = body.action === "preview"; }
    if (!rows.length || rows.length > 2000) throw new Error("Importa entre 1 y 2000 filas.");
    return Response.json(preview ? { rows, importMode: mode } : await confirmAccountsFile(actor.tenant.id, plan.id, actor.user.id, rows, mode));
  } catch (error) { return importErrorResponse(error); }
}
