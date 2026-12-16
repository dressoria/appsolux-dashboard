import "@/lib/security/server-only";
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { customerColumns, processImportRows, existingPeopleImportKeys, type ImportPreviewRow } from "./customer-import";
import { supplierColumns, processSupplierImportRows, type SupplierImportRow } from "./supplier-import";
import { parseFlexibleBool, parseImportMode } from "./import-export-contracts";
import { validateCustomerIdentification } from "./customer-fiscal";
import { getLimit } from "./plans";
import { isUnlimitedCommercialVolume } from "./billing-access-policy";
export async function confirmPeopleImport(module: "customers" | "suppliers", tenantId: string, userId: string, input: Record<string, unknown>, supportSessionId?: string) {
  const mode = parseImportMode(input.importMode), overwrite = input.overwriteBlanks === true;
  if (input.overwriteBlanks !== undefined && typeof input.overwriteBlanks !== "boolean") throw new Error("Autorización de vaciado inválida.");
  if (!Array.isArray(input.rows) || !input.rows.length || input.rows.length > 2000) throw new Error("Envía entre 1 y 2000 filas.");
  const columns = module === "customers" ? customerColumns : supplierColumns;
  const rows = (input.rows as ImportPreviewRow[]).filter(row => row?.selectedForImport === true && row.status !== "EXCLUDED");
  for (const row of rows) if (!row.data || typeof row.data !== "object" || Object.entries(row.data).some(([key, value]) => !columns.includes(key as never) || typeof value !== "string" || value.length > 20000)) throw new Error("Fila de importación inválida.");
  const limit = module === "customers" && !isUnlimitedCommercialVolume("customers") ? await getLimit(tenantId, "customers") : Infinity;
  const db = getPrismaClient();
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext(${`import:${module}`}))::text`;
    const existing = module === "customers" ? await tx.lightweightCustomer.findMany({ where: { tenantId } }) : await tx.lightweightSupplier.findMany({ where: { tenantId } });
    const ids = existingPeopleImportKeys(existing);
    const preview = module === "customers" ? processImportRows(rows.map(r => r.data), ids, mode) : processSupplierImportRows(rows.map(r => r.data as unknown as SupplierImportRow), ids, mode);
    if (preview.rows.some(row => row.status === "NEEDS_REVIEW")) throw new Error("Hay filas con errores o coincidencias ambiguas. Corrige la previsualización.");
    let imported = 0, updated = 0;
    if (existing.length + preview.counts.ready > limit) throw new Error("La importación supera el límite del plan.");
    for (const [index, row] of preview.rows.entries()) {
      if (row.status !== "READY" && row.status !== "UPDATE_EXISTING") continue;
      const d = row.data as unknown as Record<string, string>, type = d.identificationType as "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID";
      const identification = d.identification ? validateCustomerIdentification(type, d.identification) : null;
      const matches = existing.filter(item => identification ? item.identification?.toUpperCase() === identification.toUpperCase() : !item.identification && item.name.toLowerCase() === d.name.toLowerCase());
      if (matches.length > 1) throw new Error("Identificación ambigua; revisa el registro de destino.");
      const target = matches[0];
      const provided = new Set(rows[index].providedFields ?? Object.keys(rows[index].data));
      const data = Object.fromEntries(columns.filter(key => provided.has(key)).filter(key => !["identification", "identificationType", "isActive"].includes(key)).filter(key => d[key] !== undefined && (d[key] !== "" || overwrite) && !(target && ["name"].includes(key) && !d[key])).map(key => [key, d[key] || (key === "country" ? "" : null)]));
      if (d.isActive) data.isActive = parseFlexibleBool(d.isActive, true) as never;
      if (target) {
        if (module === "customers") await tx.lightweightCustomer.update({ where: { id: target.id, tenantId }, data: data as Prisma.LightweightCustomerUpdateInput });
        else { delete data.notes; await tx.lightweightSupplier.update({ where: { id: target.id, tenantId }, data: data as Prisma.LightweightSupplierUpdateInput }); }
        updated++;
      } else if (mode !== "update_only") {
        const common: Record<string, unknown> = { ...data, tenantId, name: d.name, identificationType: identification ? type : null, identification };
        if (module === "customers") await tx.lightweightCustomer.create({ data: common as Prisma.LightweightCustomerUncheckedCreateInput });
        else { delete common.notes; await tx.lightweightSupplier.create({ data: common as Prisma.LightweightSupplierUncheckedCreateInput }); }
        imported++;
      }
    }
    await tx.auditLog.create({ data: { tenantId, userId, action: `${module}.imported`, entityType: "Import", metadata: { mode, overwriteBlanks: overwrite, imported, updated, skippedExisting: preview.counts.skipExisting, skippedDuplicateFile: preview.counts.skipDuplicateFile, supportSessionId: supportSessionId ?? null } } });
    if (supportSessionId) await tx.adminSupportAuditEntry.create({ data: { sessionId: supportSessionId, tenantId, adminEmail: (await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })).email, operation: `${module}.import`, result: "success", details: { imported, updated, mode } } });
    return { imported, updated, skippedExisting: preview.counts.skipExisting, skippedDuplicateFile: preview.counts.skipDuplicateFile, failed: 0 };
  }, { timeout: 60000 });
}
