import "@/lib/security/server-only";
import { readMappedFile } from "./tabular-file";
import { processImportRows, type CustomerImportRow } from "./customer-import";
import type { ImportMode } from "./import-export-contracts";

export const supplierColumns = [
  "identificationType",
  "identification",
  "name",
  "tradeName",
  "email",
  "phone",
  "address",
  "country",
  "province",
  "city",
  "supplierType",
  "supplierOrigin",
  "groupName",
  "notes",
  "isActive",
] as const;

export type SupplierImportRow = Record<(typeof supplierColumns)[number], string>;

export type SupplierImportRowStatus = "READY" | "SKIP_EXISTING" | "SKIP_DUPLICATE_FILE" | "NEEDS_REVIEW" | "EXCLUDED" | "UPDATE_EXISTING";
export type SupplierImportIssue = { field: string; message: string };
export type SupplierImportPreviewRow = {
  rowNumber: number;
  data: SupplierImportRow;
  status: SupplierImportRowStatus;
  issues: SupplierImportIssue[];
  selectedForImport: boolean;
  autofilledFields: string[];
  providedFields?: string[];
};
export type SupplierImportPreviewResult = {
  rows: SupplierImportPreviewRow[];
  counts: { ready: number; skipExisting: number; skipDuplicateFile: number; needsReview: number };
};

export const MAX_SUPPLIER_IMPORT_ROWS = 2000;
export async function readSupplierImport(file: File): Promise<SupplierImportRow[]> {
  return await readMappedFile(file, "suppliers", supplierColumns, ["identification"]) as SupplierImportRow[];
}
export function processSupplierImportRows(rows: SupplierImportRow[], existingIdentifications: Set<string>, importMode: ImportMode = "create_skip_existing") {
  const normalized = rows.map(row => ({ ...row, customerType: row.supplierType, customerOrigin: row.supplierOrigin }) as unknown as CustomerImportRow);
  const preview = processImportRows(normalized, existingIdentifications, importMode);
  preview.rows.forEach(row => {
    if (!row.data.identification && !existingIdentifications.has(`@name:${row.data.name.toLowerCase()}`)) {
      row.status = "NEEDS_REVIEW"; row.issues.push({ field: "identification", message: "Un proveedor nuevo requiere identificación válida." });
    }
  });
  return { ...preview, rows: preview.rows.map(row => ({ ...row, data: Object.fromEntries(supplierColumns.map(key => [key, key === "supplierType" ? row.data.customerType : key === "supplierOrigin" ? row.data.customerOrigin : row.data[key as keyof CustomerImportRow] ?? ""])) as SupplierImportRow })) };
}
