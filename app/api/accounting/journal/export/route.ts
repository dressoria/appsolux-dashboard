import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getJournalEntries } from "@/lib/core/accounting-journal";
import type { AccountingSourceType } from "@prisma/client";
import ExcelJS from "exceljs";

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: "Contabilidad",
  OPENING: "Apertura",
  SALE: "Ventas",
  PURCHASE: "Compras",
  TREASURY: "Tesorería",
  CLOSING: "Cierre",
  REVERSAL: "Reversión",
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Borrador",
  POSTED: "Contabilizado",
  REVERSED: "Reversado",
};

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });

  const sp = req.nextUrl.searchParams;
  const filters = {
    sourceType: (sp.get("sourceType") as AccountingSourceType) || undefined,
    dateFrom: sp.get("dateFrom") ? new Date(sp.get("dateFrom")!) : undefined,
    dateTo: sp.get("dateTo") ? new Date(sp.get("dateTo")!) : undefined,
    search: sp.get("search") || undefined,
  };

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Libro diario");

  sheet.columns = [
    { header: "#", key: "num", width: 6 },
    { header: "Fecha", key: "fecha", width: 12 },
    { header: "Registro", key: "registro", width: 22 },
    { header: "Secuencial", key: "secuencial", width: 12 },
    { header: "Origen", key: "origen", width: 14 },
    { header: "Referencia origen", key: "refOrigen", width: 20 },
    { header: "Descripción", key: "descripcion", width: 30 },
    { header: "Debe", key: "debe", width: 14 },
    { header: "Haber", key: "haber", width: 14 },
    { header: "Estado", key: "estado", width: 14 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true };
  headerRow.fill = {
    type: "pattern", pattern: "solid",
    fgColor: { argb: "FFE0E0E0" },
  };

  const BATCH_SIZE = 500;
  let page = 1;
  let idx = 0;
  let hasMore = true;

  while (hasMore) {
    const result = await getJournalEntries(tenant.id, {
      ...filters,
      page,
      pageSize: BATCH_SIZE,
    });

    for (const e of result.entries) {
      idx++;
      const parts = e.number.split("-");
      const seq = parts[parts.length - 1];
      sheet.addRow({
        num: idx,
        fecha: new Date(e.date).toLocaleDateString("es-EC"),
        registro: e.number,
        secuencial: seq ? parseInt(seq, 10) : e.number,
        origen: SOURCE_LABELS[e.sourceType] ?? e.sourceType,
        refOrigen: e.sourceId ?? "",
        descripcion: e.description,
        debe: Number(e.totalDebit),
        haber: Number(e.totalCredit),
        estado: STATUS_LABELS[e.status] ?? e.status,
      });
    }

    hasMore = result.entries.length === BATCH_SIZE;
    page++;
  }

  sheet.getColumn("debe").numFmt = "#,##0.00";
  sheet.getColumn("haber").numFmt = "#,##0.00";

  const buffer = await workbook.xlsx.writeBuffer();

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="libro-diario.xlsx"`,
    },
  });
}
