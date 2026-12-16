import "@/lib/security/server-only";
import ExcelJS from "exceljs";
import { getPrismaClient } from "@/lib/db/prisma";
import { IMPORT_COLUMNS } from "./sales-import-template";
import { csvBuffer } from "./import-export-contracts";
export async function exportImportedSales(tenantId: string, format: "csv" | "xlsx", filters: { from?: Date; to?: Date } = {}) {
  const documents = await getPrismaClient().externalSalesDocument.findMany({ where: { tenantId, issueDate: { gte: filters.from, lte: filters.to } }, include: { items: true }, orderBy: [{ issueDate: "asc" }, { documentNumber: "asc" }], take: 2001 });
  const rows: unknown[][] = [];
  const date = (value: Date | null) => value ? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(value) : "";
  for (const doc of documents) {
    const lines = doc.items.length ? doc.items : [null];
    for (const item of lines) rows.push([doc.documentType, doc.documentNumber, doc.accessKey ?? "", date(doc.authorizationDate), date(doc.issueDate), doc.subtotal.toFixed(2), doc.taxTotal.toFixed(2), doc.total.toFixed(2), doc.customerIdentificationType ?? "", doc.customerIdentification ?? "", doc.customerName, item?.productCode ?? "", item?.taxCategory === "NON_OBJECT" || item?.taxCategory === "EXEMPT" ? item.taxCategory : item?.taxRate.toString() ?? "0", item?.quantity.toFixed(4) ?? "1", item?.unitPrice.toFixed(6) ?? doc.subtotal.toFixed(6), item?.discountAmount.toFixed(2) ?? "0", item?.observation ?? item?.productName ?? "", doc.observation ?? ""]);
  }
  if (rows.length > 2000 || documents.length > 2000) throw new Error("Exporta un rango de fechas con un máximo de 2000 líneas.");
  if (format === "csv") return csvBuffer(IMPORT_COLUMNS, rows);
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet("VENTAS"); sheet.addRow([...IMPORT_COLUMNS]); rows.forEach(row => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
