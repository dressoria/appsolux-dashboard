import "@/lib/security/server-only";
import ExcelJS from "exceljs";
import { getPrismaClient } from "@/lib/db/prisma";
import { csvBuffer } from "../import-export-contracts";
export const OBLIGATION_COLUMNS = ["tipo", "identificacion", "nombre", "numero_documento", "fecha_emision", "fecha_vencimiento", "valor_original", "saldo_pendiente", "observacion"] as const;
export async function obligationFile(tenantId: string, format: "csv" | "xlsx", template = false) {
  const rows: unknown[][] = [];
  const date = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
  if (!template) {
    const items = await getPrismaClient().treasuryObligation.findMany({ where: { tenantId, documentType: "IMPORTED_OPENING_BALANCE" }, include: { customer: true, supplier: true }, take: 1001, orderBy: { createdAt: "asc" } });
    if (items.length > 1000) throw new Error("La exportación supera 1000 obligaciones.");
    for (const item of items) { const party = item.customer ?? item.supplier; rows.push([item.type, party?.identification ?? "", party?.name ?? "", item.documentNumber ?? "", date(item.issueDate), date(item.dueDate), item.originalAmount.toFixed(2), item.balance.toFixed(2), item.notes ?? ""]); }
  }
  if (format === "csv") return csvBuffer(OBLIGATION_COLUMNS, rows);
  const workbook = new ExcelJS.Workbook(), sheet = workbook.addWorksheet("Saldos iniciales"); sheet.addRow([...OBLIGATION_COLUMNS]); rows.forEach(row => sheet.addRow(row)); sheet.getColumn(2).numFmt = "@";
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
