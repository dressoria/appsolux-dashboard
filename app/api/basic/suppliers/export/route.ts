import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { csvBuffer } from "@/lib/core/import-export-contracts";
import ExcelJS from "exceljs";


import { getPrismaClient } from "@/lib/db/prisma";


import { generatePdfTable } from "@/lib/core/pdf-table";
import { supplierColumns } from "@/lib/core/supplier-import";

const BRAND_HEX = "1E52F1";

async function GETHandler(request: Request) {
  try {
  const { tenant } = await importActor("suppliers", false);
  const params = new URL(request.url).searchParams;
  const q = params.get("q")?.trim();
  const status = params.get("status");
  const type = params.get("type");
  const origin = params.get("origin");

  const prisma = getPrismaClient();
  const suppliers = await prisma.lightweightSupplier.findMany({
    where: {
      tenantId: tenant.id,
      ...(status ? { isActive: status === "active" } : {}),
      ...(type ? { supplierType: type } : {}),
      ...(origin ? { supplierOrigin: origin } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { tradeName: { contains: q, mode: "insensitive" as const } },
              { identification: { contains: q } },
              { email: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
  });

  const buyerIds = [
    ...new Set(
      suppliers
        .map((s) => s.assignedBuyerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const buyerUsers =
    buyerIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: buyerIds } },
          select: { id: true, name: true },
        })
      : [];
  const buyerMap = new Map(buyerUsers.map((u) => [u.id, u.name ?? "—"]));

  const dateFormatter = new Intl.DateTimeFormat("es-EC", { dateStyle: "short" });

  if (params.get("format") === "pdf") {
    const rows = suppliers.map((s) => ({
      type: s.identificationType ?? "—",
      identification: s.identification ?? "—",
      name: s.tradeName ? `${s.name}\n${s.tradeName}` : s.name,
      origin: s.supplierOrigin ?? "—",
      email: s.email ?? "—",
      phone: s.phone ?? "—",
      address: s.address ?? "—",
      location: [s.city, s.province].filter(Boolean).join(", ") || "—",
      buyer: s.assignedBuyerId
        ? (buyerMap.get(s.assignedBuyerId) ?? "—")
        : "—",
      createdAt: dateFormatter.format(s.createdAt),
      status: s.isActive ? "Activo" : "Inactivo",
    }));

    const pdfBytes = await generatePdfTable({
      title: "LISTA DE PROVEEDORES",
      subtitle: `${tenant.name} — Generado ${dateFormatter.format(new Date())}`,
      landscape: true,
      columns: [
        { header: "Tipo", key: "type", width: 55 },
        { header: "Identificación", key: "identification", width: 75 },
        { header: "Nombre / Razón social", key: "name", width: 130 },
        { header: "Origen", key: "origin", width: 50 },
        { header: "Email", key: "email", width: 100 },
        { header: "Teléfono", key: "phone", width: 65 },
        { header: "Ubicación", key: "location", width: 80 },
        { header: "Comprador", key: "buyer", width: 70 },
        { header: "Registro", key: "createdAt", width: 55 },
        { header: "Estado", key: "status", width: 40 },
      ],
      rows,
    });

    return new Response(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="proveedores.pdf"',
      },
    });
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Facturom";
  const sheet = workbook.addWorksheet("Proveedores");

  const importableHeaders = [...supplierColumns] as string[];
  const allHeaders = [...importableHeaders, "comprador", "registro"];
  sheet.columns = allHeaders.map((h) => ({
    header: h,
    key: h,
    width: h === "name" || h === "address" ? 34 : h === "tradeName" || h === "email" ? 28 : 18,
  }));

  for (const s of suppliers) {
    sheet.addRow({
      isActive: s.isActive ? "true" : "false",
      identificationType: s.identificationType ?? "",
      identification: s.identification ?? "",
      name: s.name,
      tradeName: s.tradeName ?? "",
      email: s.email ?? "",
      phone: s.phone ?? "",
      address: s.address ?? "",
      country: s.country ?? "Ecuador",
      province: s.province ?? "",
      city: s.city ?? "",
      supplierType: s.supplierType ?? "",
      supplierOrigin: s.supplierOrigin ?? "",
      groupName: s.groupName ?? "",
      notes: "",
      comprador: s.assignedBuyerId
        ? (buyerMap.get(s.assignedBuyerId) ?? "—")
        : "",
      registro: dateFormatter.format(s.createdAt),
      estado: s.isActive ? "Activo" : "Inactivo",
    });
  }

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: `FF${BRAND_HEX}` },
  };
  headerRow.alignment = { vertical: "middle" };

  sheet.views = [{ state: "frozen", ySplit: 1, xSplit: 0 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columns.length },
  };

  for (let i = 2; i <= suppliers.length + 1; i++) {
    if (i % 2 === 0) {
      const row = sheet.getRow(i);
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF0F4FF" },
      };
    }
  }

  const instrSheet = workbook.addWorksheet("Instrucciones");
  instrSheet.addRows([
    ["Este archivo es compatible con Importar proveedores de Facturom."],
    [],
    ["Las columnas comprador, registro y estado son informativas y se ignoran al importar."],
    ["Puedes cargar este archivo en otra empresa/tenant autorizada."],
    ["Proveedores con la misma identificación se omiten automáticamente (no se duplican)."],
  ]);
  instrSheet.getColumn(1).width = 80;

  if (params.get("format") === "csv") {
    const rows = sheet.getRows(2, suppliers.length)?.map(row => (row.values as unknown[]).slice(1)) ?? [];
    return new Response(new Uint8Array(csvBuffer(allHeaders, rows)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="suppliers.csv"' } });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const today = new Date().toISOString().slice(0, 10);
  return new Response(Buffer.from(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="facturom-proveedores-${today}.xlsx"`,
    },
  });
  } catch (error) { return importErrorResponse(error); }
}

export const GET = withSupportAudit(GETHandler);
