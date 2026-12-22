import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { csvBuffer } from "@/lib/core/import-export-contracts";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getPrismaClient } from "@/lib/db/prisma";
import {
  getGeneralLedgerSummary,
  getTrialBalanceReport,
  getIncomeStatementReport,
  getBalanceSheetReport,
  getCashFlowStatement,
  getEquityChangesStatement,
} from "@/lib/core/accounting-reports";
import {
  exportCashFlowXlsx,
  exportEquityChangesXlsx,
  exportChartOfAccountsXlsx,
} from "@/lib/core/accounting-export";
import { getAccountTree } from "@/lib/core/accounting-accounts";
import { Decimal } from "@prisma/client/runtime/library";

function binaryResponse(data: Buffer | Uint8Array, contentType: string, filename: string) {
  return new NextResponse(data as unknown as BodyInit, {
    headers: { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${filename}"` },
  });
}

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function dec(v: Decimal | number): number {
  return typeof v === "number" ? v : v.toNumber();
}

const fmtNum = (n: number) => n.toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function getTenantMeta(tenantId: string, tenantName: string) {
  const prisma = getPrismaClient();
  const data = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { legalName: true, taxIdentificationValue: true },
  });
  return {
    name: (data?.legalName as string) || tenantName || "Empresa",
    ruc: (data?.taxIdentificationValue as string) || "",
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const plan = await getActivePlan(tenant.id);
  if (!plan) return NextResponse.json({ error: "No hay plan activo." }, { status: 404 });

  const sp = req.nextUrl.searchParams;
  const report = sp.get("report");
  const format = sp.get("format") ?? "xlsx";
  const dateFrom = sp.get("dateFrom");
  const dateTo = sp.get("dateTo");
  try {
    if (dateTo) parseAccountingReportDate(dateTo, true);
    if (dateFrom) parseAccountingReportDate(dateFrom);
    if (dateFrom && dateTo && dateFrom > dateTo) {
      throw new Error("La fecha inicial no puede superar la fecha final.");
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Fechas inválidas." }, { status: 400 });
  }

  const tenantName = tenant.name ?? "Empresa";
  const meta = { tenantName, dateFrom: dateFrom ?? "", dateTo: dateTo ?? "" };
  const projectId = sp.get("projectId") || undefined;
  const costCenterId = sp.get("costCenterId") || undefined;
  const genDate = new Date().toLocaleDateString("es-EC", { timeZone: "America/Guayaquil" });

  if (report === "chart") {
    const accounts = await getAccountTree(tenant.id, plan.id);
    const buf = await exportChartOfAccountsXlsx(
      accounts.map((a) => ({
        code: a.code, name: a.name, rootType: a.rootType, normalBalance: a.normalBalance,
        isGroup: a.isGroup, active: a.active, f101Code: a.f101Code, superciaCode: a.superciaCode,
      })),
      { tenantName, planName: plan.name },
    );
    if (format === "csv") { const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buf as never); const sheet = workbook.worksheets[0]; const headers = (sheet.getRow(1).values as string[]).slice(1); const rows = sheet.getRows(2, accounts.length)?.map(row => (row.values as unknown[]).slice(1)) ?? []; return binaryResponse(csvBuffer(headers, rows), "text/csv; charset=utf-8", "plan-cuentas.csv"); }
    return binaryResponse(buf, XLSX_TYPE, "plan-cuentas.xlsx");
  }

  if (!dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: dateFrom, dateTo." }, { status: 400 });
  }

  const tmeta = await getTenantMeta(tenant.id, tenantName);

  // ─── Libro mayor ─────────────────────────────────────────────────
  if (report === "ledger") {
    const accountId = sp.get("accountId") || undefined;
    const data = await getGeneralLedgerSummary(tenant.id, {
      planId: plan.id,
      dateFrom: parseAccountingReportDate(dateFrom),
      dateTo: parseAccountingReportDate(dateTo, true),
      sourceType: sp.get("sourceType") || undefined,
      projectId, costCenterId, accountId,
    });

    if (format === "pdf") {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const pw = 842; const ph = 595;
      let page = doc.addPage([pw, ph]);
      let y = ph - 36;
      const m = 30;
      const drawH = () => {
        page.drawText(tmeta.name, { x: m, y, size: 10, font: bold }); y -= 13;
        if (tmeta.ruc) { page.drawText(`RUC: ${tmeta.ruc}`, { x: m, y, size: 8, font }); y -= 12; }
        page.drawText("LIBRO MAYOR", { x: m, y, size: 10, font: bold }); y -= 12;
        page.drawText(`Del ${dateFrom} al ${dateTo}  •  Generado: ${genDate}`, { x: m, y, size: 7, font }); y -= 16;
        const cols = [m, m+40, m+110, m+350, m+440, m+530, m+620, m+710];
        const heads = ["#", "Código", "Cuenta", "Saldo ant.", "Debe", "Haber", "Saldo"];
        heads.forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 7, font: bold }));
        y -= 10;
        page.drawLine({ start: { x: m, y: y+2 }, end: { x: pw-m, y: y+2 }, thickness: 0.5 });
      };
      drawH();
      data.rows.forEach((r, i) => {
        if (y < 40) { page = doc.addPage([pw, ph]); y = ph - 36; drawH(); }
        const f = r.isGroup ? bold : font;
        const indent = (r.level - 1) * 8;
        page.drawText(String(i + 1), { x: m, y, size: 6, font: f });
        page.drawText(r.code, { x: m + 40, y, size: 6, font: f });
        page.drawText(r.name.substring(0, 40), { x: m + 110 + indent, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.saldoAnterior)), { x: m + 350, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.debit)), { x: m + 440, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.credit)), { x: m + 530, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.saldo)), { x: m + 620, y, size: 6, font: f });
        y -= 10;
      });
      return binaryResponse(Buffer.from(await doc.save()), "application/pdf", "libro-mayor.pdf");
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Libro mayor");
    ws.addRow([tmeta.name]); ws.getRow(1).font = { bold: true };
    if (tmeta.ruc) ws.addRow([`RUC: ${tmeta.ruc}`]);
    ws.addRow(["LIBRO MAYOR"]);
    ws.addRow([`Del ${dateFrom} al ${dateTo}`]);
    ws.addRow([`Generado: ${genDate}`]);
    ws.addRow([]);
    ws.addRow(["#", "Código", "Cuenta contable", "Saldo anterior", "Debe", "Haber", "Saldo"]);
    ws.lastRow!.font = { bold: true };

    data.rows.forEach((r, i) => {
      const row = ws.addRow([i + 1, r.code, r.name, dec(r.saldoAnterior), dec(r.debit), dec(r.credit), dec(r.saldo)]);
      if (r.isGroup) row.font = { bold: true };
    });
    const tr = ws.addRow(["", "", "TOTAL", dec(data.totals.saldoAnterior), dec(data.totals.debit), dec(data.totals.credit), dec(data.totals.saldo)]);
    tr.font = { bold: true };
    ws.getColumn(1).width = 6; ws.getColumn(2).width = 16; ws.getColumn(3).width = 45;
    for (let c = 4; c <= 7; c++) { ws.getColumn(c).width = 18; ws.getColumn(c).numFmt = "#,##0.00"; }
    return binaryResponse(Buffer.from(await wb.xlsx.writeBuffer()), XLSX_TYPE, "libro-mayor.xlsx");
  }

  // ─── Balance de comprobación ─────────────────────────────────────
  if (report === "trial-balance") {
    const data = await getTrialBalanceReport(tenant.id, {
      planId: plan.id,
      dateFrom: parseAccountingReportDate(dateFrom),
      dateTo: parseAccountingReportDate(dateTo, true),
      projectId, costCenterId,
      includeZeros: sp.get("includeZeros") === "true",
    });

    if (format === "pdf") {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const pw = 842; const ph = 595;
      let page = doc.addPage([pw, ph]);
      let y = ph - 36;
      const m = 24;
      const drawH = () => {
        page.drawText(tmeta.name, { x: m, y, size: 10, font: bold }); y -= 13;
        if (tmeta.ruc) { page.drawText(`RUC: ${tmeta.ruc}`, { x: m, y, size: 8, font }); y -= 12; }
        page.drawText("BALANCE DE COMPROBACIÓN", { x: m, y, size: 10, font: bold }); y -= 12;
        page.drawText(`Del ${dateFrom} al ${dateTo}  •  Generado: ${genDate}`, { x: m, y, size: 7, font }); y -= 16;
        const heads = ["#", "Código", "Cuenta", "Saldo ant.", "Debe", "Haber", "Deudor", "Acreedor"];
        const cols = [m, m+30, m+100, m+340, m+430, m+510, m+590, m+680];
        heads.forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 7, font: bold }));
        y -= 10;
        page.drawLine({ start: { x: m, y: y+2 }, end: { x: pw-m, y: y+2 }, thickness: 0.5 });
      };
      drawH();
      data.rows.forEach((r, i) => {
        if (y < 40) { page = doc.addPage([pw, ph]); y = ph - 36; drawH(); }
        const f = r.isGroup ? bold : font;
        const indent = (r.level - 1) * 8;
        const cols = [m, m+30, m+100, m+340, m+430, m+510, m+590, m+680];
        page.drawText(String(i+1), { x: cols[0], y, size: 6, font: f });
        page.drawText(r.code, { x: cols[1], y, size: 6, font: f });
        page.drawText(r.name.substring(0, 36), { x: cols[2] + indent, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.saldoAnterior)), { x: cols[3], y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.debit)), { x: cols[4], y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.credit)), { x: cols[5], y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.deudor)), { x: cols[6], y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.acreedor)), { x: cols[7], y, size: 6, font: f });
        y -= 10;
      });
      return binaryResponse(Buffer.from(await doc.save()), "application/pdf", "balance-comprobacion.pdf");
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Balance de Comprobación");
    ws.addRow([tmeta.name]); ws.getRow(1).font = { bold: true };
    if (tmeta.ruc) ws.addRow([`RUC: ${tmeta.ruc}`]);
    ws.addRow(["BALANCE DE COMPROBACIÓN"]);
    ws.addRow([`Del ${dateFrom} al ${dateTo}`]);
    ws.addRow([`Generado: ${genDate}`]);
    ws.addRow([]);
    ws.addRow(["#", "Código", "Cuenta contable", "Saldo anterior", "Debe", "Haber", "Deudor", "Acreedor"]);
    ws.lastRow!.font = { bold: true };

    data.rows.forEach((r, i) => {
      const row = ws.addRow([i+1, r.code, r.name, dec(r.saldoAnterior), dec(r.debit), dec(r.credit), dec(r.deudor), dec(r.acreedor)]);
      if (r.isGroup) row.font = { bold: true };
    });
    const tr = ws.addRow(["", "", "TOTAL", dec(data.totals.saldoAnterior), dec(data.totals.debit), dec(data.totals.credit), dec(data.totals.deudor), dec(data.totals.acreedor)]);
    tr.font = { bold: true };
    ws.getColumn(1).width = 6; ws.getColumn(2).width = 16; ws.getColumn(3).width = 42;
    for (let c = 4; c <= 8; c++) { ws.getColumn(c).width = 16; ws.getColumn(c).numFmt = "#,##0.00"; }
    return binaryResponse(Buffer.from(await wb.xlsx.writeBuffer()), XLSX_TYPE, "balance-comprobacion.xlsx");
  }

  // ─── Estado de pérdidas y ganancias ──────────────────────────────
  if (report === "income-statement") {
    const data = await getIncomeStatementReport(tenant.id, {
      planId: plan.id,
      dateFrom: parseAccountingReportDate(dateFrom),
      dateTo: parseAccountingReportDate(dateTo, true),
      projectId, costCenterId,
    });

    if (format === "pdf") {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const pw = 612; const ph = 792;
      let page = doc.addPage([pw, ph]);
      let y = ph - 36;
      const m = 36;
      const drawH = () => {
        page.drawText(tmeta.name, { x: m, y, size: 11, font: bold }); y -= 14;
        if (tmeta.ruc) { page.drawText(`RUC: ${tmeta.ruc}`, { x: m, y, size: 8, font }); y -= 12; }
        page.drawText("ESTADO DE PÉRDIDAS Y GANANCIAS", { x: m, y, size: 10, font: bold }); y -= 13;
        page.drawText(`Del ${dateFrom} al ${dateTo}  •  Generado: ${genDate}`, { x: m, y, size: 7, font }); y -= 18;
        ["Cód. F101", "Código", "Cuenta", "Valor"].forEach((h, i) =>
          page.drawText(h, { x: [m, m+60, m+130, m+420][i], y, size: 7, font: bold }));
        y -= 10;
        page.drawLine({ start: { x: m, y: y+2 }, end: { x: pw-m, y: y+2 }, thickness: 0.5 });
      };
      drawH();
      for (const r of data.rows) {
        if (y < 60) { page = doc.addPage([pw, ph]); y = ph - 36; drawH(); }
        const f = r.isGroup ? bold : font;
        const indent = (r.level - 1) * 10;
        page.drawText(r.f101Code ?? "", { x: m, y, size: 6, font: f });
        page.drawText(r.code, { x: m + 60, y, size: 6, font: f });
        page.drawText(r.name.substring(0, 45), { x: m + 130 + indent, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.balance)), { x: m + 420, y, size: 6, font: f });
        y -= 10;
      }
      y -= 6;
      page.drawLine({ start: { x: m, y: y+8 }, end: { x: pw-m, y: y+8 }, thickness: 1 });
      const isProfit = data.netResult.greaterThanOrEqualTo(0);
      page.drawText(isProfit ? "UTILIDAD DEL EJERCICIO" : "PÉRDIDA DEL EJERCICIO", { x: m, y, size: 9, font: bold });
      page.drawText(fmtNum(dec(data.netResult)), { x: m + 420, y, size: 9, font: bold });
      return binaryResponse(Buffer.from(await doc.save()), "application/pdf", "estado-resultados.pdf");
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Pérdidas y Ganancias");
    ws.addRow([tmeta.name]); ws.getRow(1).font = { bold: true };
    if (tmeta.ruc) ws.addRow([`RUC: ${tmeta.ruc}`]);
    ws.addRow(["ESTADO DE PÉRDIDAS Y GANANCIAS"]);
    ws.addRow([`Del ${dateFrom} al ${dateTo}`]);
    ws.addRow([`Generado: ${genDate}`]);
    ws.addRow([]);
    ws.addRow(["Cód. F101", "Código", "Cuenta", "Valor"]);
    ws.lastRow!.font = { bold: true };

    for (const r of data.rows) {
      const row = ws.addRow([r.f101Code ?? "", r.code, r.name, dec(r.balance)]);
      if (r.isGroup) row.font = { bold: true };
    }
    ws.addRow([]);
    const isProfit = data.netResult.greaterThanOrEqualTo(0);
    const sr = ws.addRow(["", "", isProfit ? "UTILIDAD DEL EJERCICIO" : "PÉRDIDA DEL EJERCICIO", dec(data.netResult)]);
    sr.font = { bold: true };
    ws.getColumn(1).width = 12; ws.getColumn(2).width = 16; ws.getColumn(3).width = 48; ws.getColumn(4).width = 18;
    ws.getColumn(4).numFmt = "#,##0.00";
    return binaryResponse(Buffer.from(await wb.xlsx.writeBuffer()), XLSX_TYPE, "estado-resultados.xlsx");
  }

  // ─── Estado de situación financiera ──────────────────────────────
  if (report === "balance-sheet") {
    const data = await getBalanceSheetReport(tenant.id, {
      planId: plan.id,
      dateTo: parseAccountingReportDate(dateTo, true),
      projectId, costCenterId,
    });

    if (format === "pdf") {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const pw = 612; const ph = 792;
      let page = doc.addPage([pw, ph]);
      let y = ph - 36;
      const m = 36;
      const drawH = () => {
        page.drawText(tmeta.name, { x: m, y, size: 11, font: bold }); y -= 14;
        if (tmeta.ruc) { page.drawText(`RUC: ${tmeta.ruc}`, { x: m, y, size: 8, font }); y -= 12; }
        page.drawText("ESTADO DE SITUACIÓN FINANCIERA", { x: m, y, size: 10, font: bold }); y -= 13;
        page.drawText(`Al ${dateTo}  •  Generado: ${genDate}`, { x: m, y, size: 7, font }); y -= 18;
        ["Cód. F101", "Código", "Cuenta", "Valor"].forEach((h, i) =>
          page.drawText(h, { x: [m, m+60, m+130, m+420][i], y, size: 7, font: bold }));
        y -= 10;
        page.drawLine({ start: { x: m, y: y+2 }, end: { x: pw-m, y: y+2 }, thickness: 0.5 });
      };
      drawH();
      for (const r of data.rows) {
        if (y < 80) { page = doc.addPage([pw, ph]); y = ph - 36; drawH(); }
        const f = r.isGroup ? bold : font;
        const indent = (r.level - 1) * 10;
        page.drawText(r.f101Code ?? "", { x: m, y, size: 6, font: f });
        page.drawText(r.code, { x: m + 60, y, size: 6, font: f });
        page.drawText(r.name.substring(0, 45), { x: m + 130 + indent, y, size: 6, font: f });
        page.drawText(fmtNum(dec(r.balance)), { x: m + 420, y, size: 6, font: f });
        y -= 10;
      }
      y -= 6;
      page.drawLine({ start: { x: m, y: y+8 }, end: { x: pw-m, y: y+8 }, thickness: 1 });
      const tRows = [
        ["Total Activos", dec(data.totalAssets)], ["Total Pasivos", dec(data.totalLiabilities)],
        ["Total Patrimonio", dec(data.totalEquity)], ["Total Pasivo + Patrimonio", dec(data.totalLiabilitiesEquity)],
        ["Diferencia", dec(data.difference)],
      ];
      for (const [lbl, val] of tRows) {
        page.drawText(lbl as string, { x: m, y, size: 8, font: bold });
        page.drawText(fmtNum(val as number), { x: m + 420, y, size: 8, font: bold });
        y -= 12;
      }
      return binaryResponse(Buffer.from(await doc.save()), "application/pdf", "situacion-financiera.pdf");
    }

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Situación Financiera");
    ws.addRow([tmeta.name]); ws.getRow(1).font = { bold: true };
    if (tmeta.ruc) ws.addRow([`RUC: ${tmeta.ruc}`]);
    ws.addRow(["ESTADO DE SITUACIÓN FINANCIERA"]);
    ws.addRow([`Al ${dateTo}`]);
    ws.addRow([`Generado: ${genDate}`]);
    ws.addRow([]);
    ws.addRow(["Cód. F101", "Código", "Cuenta", "Valor"]);
    ws.lastRow!.font = { bold: true };

    for (const r of data.rows) {
      const row = ws.addRow([r.f101Code ?? "", r.code, r.name, dec(r.balance)]);
      if (r.isGroup) row.font = { bold: true };
    }
    ws.addRow([]);
    const tots = [
      ["Total Activos", dec(data.totalAssets)], ["Total Pasivos", dec(data.totalLiabilities)],
      ["Total Patrimonio", dec(data.totalEquity)], ["Total Pasivo + Patrimonio", dec(data.totalLiabilitiesEquity)],
      ["Diferencia", dec(data.difference)],
    ];
    for (const [lbl, val] of tots) {
      const r = ws.addRow(["", "", lbl, val]); r.font = { bold: true };
    }
    ws.getColumn(1).width = 12; ws.getColumn(2).width = 16; ws.getColumn(3).width = 48; ws.getColumn(4).width = 18;
    ws.getColumn(4).numFmt = "#,##0.00";
    return binaryResponse(Buffer.from(await wb.xlsx.writeBuffer()), XLSX_TYPE, "situacion-financiera.xlsx");
  }

  // ─── Legacy reports (cash-flow, equity-changes) ──────────────────
  const filter = { planId: plan.id, dateFrom: parseAccountingReportDate(dateFrom), dateTo: parseAccountingReportDate(dateTo, true) };

  if (report === "cash-flow") {
    try {
      const data = await getCashFlowStatement(tenant.id, filter);
      return binaryResponse(await exportCashFlowXlsx(data, meta), XLSX_TYPE, "flujo-efectivo.xlsx");
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "No se pudo exportar." }, { status: 422 });
    }
  }

  if (report === "equity-changes") {
    const data = await getEquityChangesStatement(tenant.id, filter);
    return binaryResponse(await exportEquityChangesXlsx(data.rows, data, meta), XLSX_TYPE, "cambios-patrimonio.xlsx");
  }

  return NextResponse.json({ error: "Reporte no válido." }, { status: 400 });
}
