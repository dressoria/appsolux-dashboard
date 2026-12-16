import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getActivePlan } from "@/lib/core/accounting-plan";
import {
  getBalanceSheet,
  getIncomeStatement,
} from "@/lib/core/accounting-reports";
import { parseAccountingReportDate } from "@/lib/core/accounting-report-dates";
import { Decimal } from "@prisma/client/runtime/library";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Sesión requerida." }, { status: 401 },
    );
  }

  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json(
      { error: "Permiso contable requerido." }, { status: 403 },
    );
  }

  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");

  if (gate) {
    return NextResponse.json(gate.body, { status: gate.status });
  }

  const plan = await getActivePlan(tenant.id);

  if (!plan) {
    return NextResponse.json(
      { error: "No existe un plan contable activo." }, { status: 404 },
    );
  }

  try {
    const params = req.nextUrl.searchParams;
    const report = params.get("report");

    if (report !== "balance-sheet" && report !== "income-statement") {
      throw new Error("Reporte comparativo no válido.");
    }

    const currentTo = parseAccountingReportDate(
      params.get("dateTo"), true,
    );

    const previousTo = parseAccountingReportDate(
      params.get("previousTo"), true,
    );

    const currentFrom = report === "balance-sheet"
      ? new Date(0)
      : parseAccountingReportDate(params.get("dateFrom"));

    const previousFrom = report === "balance-sheet"
      ? new Date(0)
      : parseAccountingReportDate(params.get("previousFrom"));

    if (
      currentFrom > currentTo ||
      previousFrom > previousTo ||
      previousTo >= currentTo
    ) {
      throw new Error("Verifica las fechas de comparación.");
    }

    const generate = report === "balance-sheet"
      ? getBalanceSheet
      : getIncomeStatement;

    const [current, previous] = await Promise.all([
      generate(tenant.id, {
        planId: plan.id,
        dateFrom: currentFrom,
        dateTo: currentTo,
      }),
      generate(tenant.id, {
        planId: plan.id,
        dateFrom: previousFrom,
        dateTo: previousTo,
      }),
    ]);

    const currentMap = new Map(
      current.rows.map(row => [row.accountId, row]),
    );

    const previousMap = new Map(
      previous.rows.map(row => [row.accountId, row]),
    );

    const ids = [...new Set([
      ...currentMap.keys(),
      ...previousMap.keys(),
    ])];

    function compare(
      label: string,
      currentValue: Decimal,
      previousValue: Decimal,
    ) {
      const difference = currentValue.minus(previousValue);

      return {
        label,
        current: currentValue.toFixed(2),
        previous: previousValue.toFixed(2),
        difference: difference.toFixed(2),
        percentage: previousValue.isZero()
          ? null
          : difference.div(previousValue.abs()).mul(100).toFixed(2),
      };
    }

    const rows = ids.map(id => {
      const a = currentMap.get(id);
      const b = previousMap.get(id);
      const account = a ?? b!;

      return {
        accountId: id,
        code: account.code,
        ...compare(
          account.name,
          a?.balance ?? new Decimal(0),
          b?.balance ?? new Decimal(0),
        ),
      };
    }).sort((a, b) => a.code.localeCompare(b.code));

    const totals = "netIncome" in current && "netIncome" in previous
      ? [compare("Resultado neto", current.netIncome, previous.netIncome)]
      : "totalAssets" in current && "totalAssets" in previous
        ? [
          compare("Activos", current.totalAssets, previous.totalAssets),
          compare("Pasivos", current.totalLiabilities, previous.totalLiabilities),
          compare("Patrimonio", current.totalEquity, previous.totalEquity),
        ]
        : [];

    if (params.get("format") === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet("Comparativo");

      sheet.addRow([tenant.name ?? "Empresa"]);
      sheet.addRow([
        report === "balance-sheet"
          ? "BALANCE GENERAL COMPARATIVO"
          : "ESTADO DE RESULTADOS COMPARATIVO",
      ]);

      sheet.addRow([
        "Período actual",
        report === "balance-sheet"
          ? params.get("dateTo")
          : `${params.get("dateFrom")} - ${params.get("dateTo")}`,
      ]);

      sheet.addRow([
        "Período anterior",
        report === "balance-sheet"
          ? params.get("previousTo")
          : `${params.get("previousFrom")} - ${params.get("previousTo")}`,
      ]);

      sheet.addRow([]);
      sheet.addRow([
        "Código", "Cuenta", "Actual", "Anterior",
        "Variación", "Variación %",
      ]);

      sheet.getRow(6).font = { bold: true };

      for (const row of rows) {
        sheet.addRow([
          row.code,
          row.label,
          Number(row.current),
          Number(row.previous),
          Number(row.difference),
          row.percentage === null
            ? null
            : Number(row.percentage) / 100,
        ]);
      }

      sheet.addRow([]);

      for (const row of totals) {
        const totalRow = sheet.addRow([
          "",
          row.label,
          Number(row.current),
          Number(row.previous),
          Number(row.difference),
          row.percentage === null
            ? null
            : Number(row.percentage) / 100,
        ]);

        totalRow.font = { bold: true };
      }

      sheet.getColumn(1).width = 18;
      sheet.getColumn(2).width = 55;

      for (let column = 3; column <= 5; column++) {
        sheet.getColumn(column).width = 20;
        sheet.getColumn(column).numFmt = "#,##0.00";
      }

      sheet.getColumn(6).width = 18;
      sheet.getColumn(6).numFmt = "0.00%";
      sheet.views = [{ state: "frozen", ySplit: 6 }];

      return new NextResponse(
        new Uint8Array(await workbook.xlsx.writeBuffer()),
        {
          headers: {
            "Content-Type":
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition":
              `attachment; filename="comparativo-${report}.xlsx"`,
            "Cache-Control": "no-store",
          },
        },
      );
    }

    return NextResponse.json({ report, rows, totals });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error
        ? error.message
        : "No se pudo generar el comparativo.",
    }, { status: 400 });
  }
}
