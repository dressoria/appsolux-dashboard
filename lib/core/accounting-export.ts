import "@/lib/security/server-only";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Decimal } from "@prisma/client/runtime/library";
import type { TrialBalanceRow, FinancialStatementRow, CashFlowResult, EquityChangeRow } from "./accounting-reports";

function dec(v: Decimal | number): number {
  return typeof v === "number" ? v : v.toNumber();
}

export async function exportTrialBalanceXlsx(
  rows: TrialBalanceRow[],
  meta: { tenantName: string; dateFrom: string; dateTo: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = meta.tenantName;
  const ws = wb.addWorksheet("Balance de Comprobación");

  ws.columns = [
    { header: "Código", key: "code", width: 16 },
    { header: "Cuenta", key: "name", width: 40 },
    { header: "Debe", key: "debit", width: 16 },
    { header: "Haber", key: "credit", width: 16 },
    { header: "Saldo Deudor", key: "debitBalance", width: 16 },
    { header: "Saldo Acreedor", key: "creditBalance", width: 16 },
  ];

  ws.getRow(1).font = { bold: true };

  for (const row of rows) {
    ws.addRow({
      code: row.code,
      name: row.name,
      debit: dec(row.debitTotal),
      credit: dec(row.creditTotal),
      debitBalance: dec(row.debitBalance),
      creditBalance: dec(row.creditBalance),
    });
  }

  const totalRow = ws.addRow({
    code: "",
    name: "TOTAL",
    debit: rows.reduce((s, r) => s + dec(r.debitTotal), 0),
    credit: rows.reduce((s, r) => s + dec(r.creditTotal), 0),
    debitBalance: rows.reduce((s, r) => s + dec(r.debitBalance), 0),
    creditBalance: rows.reduce((s, r) => s + dec(r.creditBalance), 0),
  });
  totalRow.font = { bold: true };

  for (let col = 3; col <= 6; col++) {
    ws.getColumn(col).numFmt = "#,##0.00";
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportIncomeStatementXlsx(
  rows: FinancialStatementRow[],
  netIncome: Decimal,
  meta: { tenantName: string; dateFrom: string; dateTo: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = meta.tenantName;
  const ws = wb.addWorksheet("Estado de Resultados");

  ws.columns = [
    { header: "Código", key: "code", width: 16 },
    { header: "Cuenta", key: "name", width: 45 },
    { header: "Saldo", key: "balance", width: 18 },
  ];

  ws.getRow(1).font = { bold: true };

  for (const row of rows) {
    const r = ws.addRow({ code: row.code, name: row.name, balance: dec(row.balance) });
    if (row.isGroup) r.font = { bold: true };
  }

  const totalRow = ws.addRow({ code: "", name: "UTILIDAD (PÉRDIDA) NETA", balance: dec(netIncome) });
  totalRow.font = { bold: true };

  ws.getColumn(3).numFmt = "#,##0.00";

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportBalanceSheetXlsx(
  rows: FinancialStatementRow[],
  totals: { totalAssets: Decimal; totalLiabilities: Decimal; totalEquity: Decimal },
  meta: { tenantName: string; dateTo: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = meta.tenantName;
  const ws = wb.addWorksheet("Balance General");

  ws.columns = [
    { header: "Código", key: "code", width: 16 },
    { header: "Cuenta", key: "name", width: 45 },
    { header: "Saldo", key: "balance", width: 18 },
  ];

  ws.getRow(1).font = { bold: true };

  for (const row of rows) {
    const r = ws.addRow({ code: row.code, name: row.name, balance: dec(row.balance) });
    if (row.isGroup) r.font = { bold: true };
  }

  ws.addRow({});
  const t1 = ws.addRow({ code: "", name: "TOTAL ACTIVOS", balance: dec(totals.totalAssets) });
  t1.font = { bold: true };
  const t2 = ws.addRow({ code: "", name: "TOTAL PASIVOS", balance: dec(totals.totalLiabilities) });
  t2.font = { bold: true };
  const t3 = ws.addRow({ code: "", name: "TOTAL PATRIMONIO", balance: dec(totals.totalEquity) });
  t3.font = { bold: true };
  const t4 = ws.addRow({
    code: "",
    name: "PASIVO + PATRIMONIO",
    balance: dec(totals.totalLiabilities) + dec(totals.totalEquity),
  });
  t4.font = { bold: true };

  ws.getColumn(3).numFmt = "#,##0.00";

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportChartOfAccountsXlsx(
  accounts: Array<{ code: string; name: string; rootType: string; normalBalance: string; isGroup: boolean; active: boolean; f101Code: string | null; superciaCode: string | null }>,
  meta: { tenantName: string; planName: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = meta.tenantName;
  const ws = wb.addWorksheet("Plan de Cuentas");

  ws.columns = [
    { header: "Código", key: "code", width: 18 },
    { header: "Nombre", key: "name", width: 50 },
    { header: "Clasificación", key: "rootType", width: 16 },
    { header: "Naturaleza", key: "normalBalance", width: 12 },
    { header: "Tipo", key: "type", width: 14 },
    { header: "Estado", key: "status", width: 10 },
    { header: "Código Supercias", key: "superciaCode", width: 16 },
    { header: "Casillero F101", key: "f101Code", width: 14 },
  ];

  ws.getRow(1).font = { bold: true };

  for (const a of accounts) {
    const r = ws.addRow({
      code: a.code,
      name: a.name,
      rootType: a.rootType,
      normalBalance: a.normalBalance,
      type: a.isGroup ? "Agrupadora" : "Movimiento",
      status: a.active ? "Activa" : "Inactiva",
      superciaCode: a.superciaCode ?? "",
      f101Code: a.f101Code ?? "",
    });
    if (a.isGroup) r.font = { bold: true };
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportTrialBalancePdf(
  rows: TrialBalanceRow[],
  meta: { tenantName: string; dateFrom: string; dateTo: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 40;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function drawHeader() {
    page.drawText(meta.tenantName, { x: margin, y, size: 12, font: boldFont });
    y -= 16;
    page.drawText("BALANCE DE COMPROBACIÓN", { x: margin, y, size: 10, font: boldFont });
    y -= 14;
    page.drawText(`Del ${meta.dateFrom} al ${meta.dateTo}`, { x: margin, y, size: 8, font });
    y -= 20;

    page.drawText("Código", { x: margin, y, size: 8, font: boldFont });
    page.drawText("Cuenta", { x: margin + 70, y, size: 8, font: boldFont });
    page.drawText("Debe", { x: 340, y, size: 8, font: boldFont });
    page.drawText("Haber", { x: 410, y, size: 8, font: boldFont });
    page.drawText("Saldo D.", { x: 470, y, size: 8, font: boldFont });
    page.drawText("Saldo A.", { x: 530, y, size: 8, font: boldFont });
    y -= 12;
    page.drawLine({ start: { x: margin, y: y + 2 }, end: { x: pageWidth - margin, y: y + 2 }, thickness: 0.5 });
  }

  drawHeader();

  const fmt = (n: Decimal) => dec(n).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  for (const row of rows) {
    if (y < margin + 30) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawHeader();
    }
    const f = row.isGroup ? boldFont : font;
    const sz = 7;
    page.drawText(row.code, { x: margin, y, size: sz, font: f });
    page.drawText(row.name.substring(0, 40), { x: margin + 70, y, size: sz, font: f });
    page.drawText(fmt(row.debitTotal), { x: 340, y, size: sz, font: f });
    page.drawText(fmt(row.creditTotal), { x: 410, y, size: sz, font: f });
    page.drawText(fmt(row.debitBalance), { x: 470, y, size: sz, font: f });
    page.drawText(fmt(row.creditBalance), { x: 530, y, size: sz, font: f });
    y -= 11;
  }

  return doc.save();
}

export async function exportGeneralReportPdf(
  title: string,
  rows: Array<{ code: string; name: string; balance: number; isGroup: boolean }>,
  meta: { tenantName: string; dateRange: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 40;
  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function drawHeader() {
    page.drawText(meta.tenantName, { x: margin, y, size: 12, font: boldFont });
    y -= 16;
    page.drawText(title, { x: margin, y, size: 10, font: boldFont });
    y -= 14;
    page.drawText(meta.dateRange, { x: margin, y, size: 8, font });
    y -= 20;
    page.drawText("Código", { x: margin, y, size: 8, font: boldFont });
    page.drawText("Cuenta", { x: margin + 80, y, size: 8, font: boldFont });
    page.drawText("Saldo", { x: 480, y, size: 8, font: boldFont });
    y -= 12;
    page.drawLine({ start: { x: margin, y: y + 2 }, end: { x: pageWidth - margin, y: y + 2 }, thickness: 0.5 });
  }

  drawHeader();

  const fmt = (n: number) => n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  for (const row of rows) {
    if (y < margin + 30) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawHeader();
    }
    const f = row.isGroup ? boldFont : font;
    page.drawText(row.code, { x: margin, y, size: 7, font: f });
    page.drawText(row.name.substring(0, 55), { x: margin + 80, y, size: 7, font: f });
    page.drawText(fmt(row.balance), { x: 480, y, size: 7, font: f });
    y -= 11;
  }

  return doc.save();
}

export async function exportCashFlowXlsx(
  data: CashFlowResult,
  meta: { tenantName: string; dateFrom: string; dateTo: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Flujo de Efectivo");
  ws.columns = [
    { header: "Código", key: "code", width: 14 },
    { header: "Concepto", key: "name", width: 50 },
    { header: "Monto", key: "amount", width: 18 },
  ];

  const title = ws.addRow([meta.tenantName, "ESTADO DE FLUJOS DE EFECTIVO"]);
  title.font = { bold: true };
  ws.addRow([`Del ${meta.dateFrom} al ${meta.dateTo}`]);
  ws.addRow([]);

  function addSection(label: string, items: { code: string; name: string; amount: { toNumber(): number } }[], total: { toNumber(): number }) {
    const h = ws.addRow([label]);
    h.font = { bold: true };
    for (const item of items) ws.addRow([item.code, item.name, item.amount.toNumber()]);
    const t = ws.addRow(["", `Total ${label}`, total.toNumber()]);
    t.font = { bold: true };
    ws.addRow([]);
  }

  addSection("Actividades de Operación", data.operatingActivities.items, data.operatingActivities.total);
  addSection("Actividades de Inversión", data.investingActivities.items, data.investingActivities.total);
  addSection("Actividades de Financiamiento", data.financingActivities.items, data.financingActivities.total);

  const summary = ws.addRow(["", "Variación neta de efectivo", data.netChange.toNumber()]);
  summary.font = { bold: true };
  ws.addRow(["", "Efectivo al inicio", data.openingCash.toNumber()]);
  const closing = ws.addRow(["", "Efectivo al cierre", data.closingCash.toNumber()]);
  closing.font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function exportEquityChangesXlsx(
  rows: EquityChangeRow[],
  totals: { totalOpening: { toNumber(): number }; totalMovements: { toNumber(): number }; totalClosing: { toNumber(): number } },
  meta: { tenantName: string; dateFrom: string; dateTo: string },
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Cambios en Patrimonio");
  ws.columns = [
    { header: "Código", key: "code", width: 14 },
    { header: "Cuenta", key: "name", width: 40 },
    { header: "Saldo Inicial", key: "opening", width: 18 },
    { header: "Movimientos", key: "movements", width: 18 },
    { header: "Saldo Final", key: "closing", width: 18 },
  ];

  const title = ws.addRow([meta.tenantName, "ESTADO DE CAMBIOS EN PATRIMONIO"]);
  title.font = { bold: true };
  ws.addRow([`Del ${meta.dateFrom} al ${meta.dateTo}`]);
  ws.addRow([]);

  for (const r of rows) {
    ws.addRow([r.code, r.name, r.openingBalance.toNumber(), r.movements.toNumber(), r.closingBalance.toNumber()]);
  }

  const t = ws.addRow(["", "TOTAL", totals.totalOpening.toNumber(), totals.totalMovements.toNumber(), totals.totalClosing.toNumber()]);
  t.font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
