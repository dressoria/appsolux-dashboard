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
import { getAccountTree } from "@/lib/core/accounting-accounts";

function binaryResponse(data: Buffer | Uint8Array, contentType: string, filename: string) {
  return new NextResponse(data as unknown as BodyInit, {
    headers: { "Content-Type": contentType, "Content-Disposition": `attachment; filename="${filename}"` },
  });
}

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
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
    return binaryResponse(buf, XLSX_TYPE, "plan-cuentas.xlsx");
  }

  if (!dateFrom || !dateTo) {
    return NextResponse.json({ error: "Parámetros requeridos: dateFrom, dateTo." }, { status: 400 });
  }

  const filter = { planId: plan.id, dateFrom: new Date(dateFrom), dateTo: new Date(dateTo) };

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
    const data = await getBalanceSheet(tenant.id, filter);
    if (format === "pdf") {
      const pdfRows = data.rows.map((r) => ({ ...r, balance: r.balance.toNumber() }));
      const pdf = await exportGeneralReportPdf("BALANCE GENERAL", pdfRows, { tenantName, dateRange: `Al ${dateTo}` });
      return binaryResponse(Buffer.from(pdf), "application/pdf", "balance-general.pdf");
    }
    return binaryResponse(await exportBalanceSheetXlsx(data.rows, data, { tenantName, dateTo: dateTo ?? "" }), XLSX_TYPE, "balance-general.xlsx");
  }

  if (report === "cash-flow") {
    const data = await getCashFlowStatement(tenant.id, filter);
    return binaryResponse(await exportCashFlowXlsx(data, meta), XLSX_TYPE, "flujo-efectivo.xlsx");
  }

  if (report === "equity-changes") {
    const data = await getEquityChangesStatement(tenant.id, filter);
    return binaryResponse(await exportEquityChangesXlsx(data.rows, data, meta), XLSX_TYPE, "cambios-patrimonio.xlsx");
  }

  return NextResponse.json({ error: "Reporte no válido. Use: trial-balance, income-statement, balance-sheet, cash-flow, equity-changes, chart." }, { status: 400 });
}
