import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { hasPermission } from "@/lib/auth/permissions";
import ExcelJS from "exceljs";
import { csvBuffer } from "@/lib/core/import-export-contracts";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getActivePlan } from "@/lib/core/accounting-plan";
import { getTrialBalance, getIncomeStatement, getBalanceSheet, getCashFlowStatement, getEquityChangesStatement } from "@/lib/core/accounting-reports";
import {
  exportTrialBalanceXlsx,
  exportIncomeStatementXlsx,
  exportBalanceSheetXlsx,
  exportTrialBalancePdf,
  exportGeneralReportPdf,
  exportChartOfAccountsXlsx,
  exportCashFlowXlsx,
  exportEquityChangesXlsx,
} from "@/lib/core/accounting-export";
import { getAccountTree, getAccountById } from "@/lib/core/accounting-accounts";
import { getGeneralLedger } from "@/lib/core/accounting-reports";

function binaryResponse(data: Buffer | Uint8Array, contentType: string, filename: string) {
  return new NextResponse(data as unknown as BodyInit, {
    headers: { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${filename}"` },
  });
}

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Fechas inválidas.",
    }, { status: 400 });
  }


  const tenantName = tenant.name ?? "Empresa";
  const meta = { tenantName, dateFrom: dateFrom ?? "", dateTo: dateTo ?? "" };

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

  const filter = { planId: plan.id, dateFrom: parseAccountingReportDate(dateFrom), dateTo: parseAccountingReportDate(dateTo, true) };

  if (report === "ledger") {
    const accountId = sp.get("accountId");

    if (!accountId || format !== "xlsx") {
      return NextResponse.json({
        error: "Selecciona una cuenta y el formato Excel.",
      }, { status: 400 });
    }

    const account = await getAccountById(tenant.id, accountId);

    if (!account || account.planId !== plan.id) {
      return NextResponse.json({
        error: "Cuenta contable no encontrada.",
      }, { status: 404 });
    }

    const rows = await getGeneralLedger(tenant.id, {
      accountId,
      dateFrom: filter.dateFrom,
      dateTo: filter.dateTo,
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Libro mayor");

    sheet.addRow([tenantName]);
    sheet.addRow(["LIBRO MAYOR"]);
    sheet.addRow([account.code, account.name]);
    sheet.addRow(["Desde", dateFrom, "Hasta", dateTo]);
    sheet.addRow([]);
    sheet.addRow([
      "Fecha", "Asiento", "Descripción",
      "Debe", "Haber", "Saldo acumulado del período",
    ]);

    sheet.getRow(6).font = { bold: true };

    for (const row of rows) {
      sheet.addRow([
        row.date.toISOString().slice(0, 10),
        row.entryNumber,
        row.lineDescription || row.description,
        row.debit.toNumber(),
        row.credit.toNumber(),
        row.balance.toNumber(),
      ]);
    }

    sheet.getColumn(1).width = 14;
    sheet.getColumn(2).width = 24;
    sheet.getColumn(3).width = 55;

    for (let col = 4; col <= 6; col++) {
      sheet.getColumn(col).width = 22;
      sheet.getColumn(col).numFmt = "#,##0.00";
    }

    return binaryResponse(
      new Uint8Array(await workbook.xlsx.writeBuffer()),
      XLSX_TYPE,
      "libro-mayor.xlsx"
    );
  }

  if (report === "trial-balance") {
    const rows = await getTrialBalance(tenant.id, filter);
    if (format === "pdf") {
      const pdf = await exportTrialBalancePdf(rows, meta);
      return binaryResponse(Buffer.from(pdf), "application/pdf", "balance-comprobacion.pdf");
    }
    return binaryResponse(await exportTrialBalanceXlsx(rows, meta), XLSX_TYPE, "balance-comprobacion.xlsx");
  }

  if (report === "income-statement") {
    const { rows, netIncome } = await getIncomeStatement(tenant.id, filter);
    if (format === "pdf") {
      const pdfRows = rows.map((r) => ({ ...r, balance: r.balance.toNumber() }));
      pdfRows.push({ code: "", name: "UTILIDAD (PÉRDIDA) NETA", balance: netIncome.toNumber(), isGroup: true } as never);
      const pdf = await exportGeneralReportPdf("ESTADO DE RESULTADOS", pdfRows, { tenantName, dateRange: `Del ${dateFrom} al ${dateTo}` });
      return binaryResponse(Buffer.from(pdf), "application/pdf", "estado-resultados.pdf");
    }
    return binaryResponse(await exportIncomeStatementXlsx(rows, netIncome, meta), XLSX_TYPE, "estado-resultados.xlsx");
  }

  if (report === "balance-sheet") {
    const data = await getBalanceSheet(tenant.id, {
      ...filter,
      dateFrom: new Date(0),
    });
    if (format === "pdf") {
      const pdfRows = data.rows.map((r) => ({ ...r, balance: r.balance.toNumber() }));
      const pdf = await exportGeneralReportPdf("BALANCE GENERAL", pdfRows, { tenantName, dateRange: `Al ${dateTo}` });
      return binaryResponse(Buffer.from(pdf), "application/pdf", "balance-general.pdf");
    }
    return binaryResponse(await exportBalanceSheetXlsx(data.rows, data, { tenantName, dateTo: dateTo ?? "" }), XLSX_TYPE, "balance-general.xlsx");
  }

  if (report === "cash-flow") {
    try {
      const data = await getCashFlowStatement(tenant.id, filter);
      return binaryResponse(
        await exportCashFlowXlsx(data, meta),
        XLSX_TYPE,
        "flujo-efectivo.xlsx",
      );
    } catch (error) {
      return NextResponse.json({
        error: error instanceof Error
          ? error.message
          : "No se pudo exportar el flujo de efectivo.",
      }, { status: 422 });
    }
  }

  if (report === "equity-changes") {
    const data = await getEquityChangesStatement(tenant.id, filter);
    return binaryResponse(await exportEquityChangesXlsx(data.rows, data, meta), XLSX_TYPE, "cambios-patrimonio.xlsx");
  }

  return NextResponse.json({ error: "Reporte no válido. Use: trial-balance, income-statement, balance-sheet, cash-flow, equity-changes, chart." }, { status: 400 });
}
