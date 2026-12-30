import { withSupportAudit } from "@/lib/core/support-route-audit";
import { importActor, importErrorResponse } from "@/lib/core/import-http";
import { csvBuffer } from "@/lib/core/import-export-contracts";
import ExcelJS from "exceljs";


import { getPrismaClient } from "@/lib/db/prisma";

import { generatePdfTable } from "@/lib/core/pdf-table";
import { customerColumns } from "@/lib/core/customer-import";

const BRAND_HEX = "1E52F1";

function resolveUserNames(
  ids: (string | null)[],
  users: { id: string; name: string | null }[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const user of users) {
    map.set(user.id, user.name ?? "—");
  }
  return map;
}

async function GETHandler(request: Request) {
  try {
  const { tenant } = await importActor("customers", false);
  const params = new URL(request.url).searchParams;
  const q = params.get("q")?.trim();
  const type = params.get("type");
  const status = params.get("status");
  const origin = params.get("origin");
  const province = params.get("province");
  const city = params.get("city");
  const date = params.get("date");
  const dayStart = date ? new Date(`${date}T00:00:00`) : null;
  const dayEnd = dayStart ? new Date(dayStart.getTime() + 86400000) : null;

  const prisma = getPrismaClient();
  const customers = await prisma.lightweightCustomer.findMany({
    where: {
      tenantId: tenant.id,
      ...(type ? { identificationType: type as never } : {}),
      ...(status ? { isActive: status === "active" } : {}),
      ...(origin ? { customerOrigin: origin } : {}),
      ...(province ? { province } : {}),
      ...(city ? { city } : {}),
      ...(dayStart && dayEnd
        ? { createdAt: { gte: dayStart, lt: dayEnd } }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { tradeName: { contains: q, mode: "insensitive" as const } },
              { identification: { contains: q } },
              { email: { contains: q, mode: "insensitive" as const } },
              { phone: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
  });

  const sellerIds = [
    ...new Set(
      customers
        .map((c) => c.assignedSellerId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const sellerUsers =
    sellerIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: sellerIds } },
          select: { id: true, name: true },
        })
      : [];
  const sellerMap = resolveUserNames(sellerIds, sellerUsers);

  const dateFormatter = new Intl.DateTimeFormat("es-EC", { dateStyle: "short" });

  if (params.get("format") === "pdf") {
    const rows = customers.map((c) => ({
      type: c.identificationType ?? "—",
      identification: c.identification ?? "—",
      name: c.tradeName ? `${c.name}\n${c.tradeName}` : c.name,
      origin: c.customerOrigin ?? "—",
      email: c.email ?? "—",
      phone: c.phone ?? "—",
      address: c.address ?? "—",
      createdAt: dateFormatter.format(c.createdAt),
      location: [c.city, c.province].filter(Boolean).join(", ") || "—",
      seller: c.assignedSellerId
        ? (sellerMap.get(c.assignedSellerId) ?? "—")
        : "—",
      status: c.isActive ? "Activo" : "Inactivo",
    }));

    const pdfBytes = await generatePdfTable({
      title: "LISTA DE CLIENTES",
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
        { header: "Vendedor", key: "seller", width: 70 },
        { header: "Registro", key: "createdAt", width: 55 },
        { header: "Estado", key: "status", width: 40 },
      ],
      rows,
    });

    return new Response(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="clientes.pdf"',
        "X-Export-Count": String(customers.length),
      },
    });
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Facturom";
  const sheet = workbook.addWorksheet("Clientes");

  const importableHeaders = [...customerColumns] as string[];
  const allHeaders = [...importableHeaders, "vendedor", "registro"];
  sheet.columns = allHeaders.map((h) => ({
    header: h,
    key: h,
    width: h === "name" || h === "address" ? 34 : h === "tradeName" || h === "email" ? 28 : 18,
    style: { numFmt: "@" },
  }));

  for (const c of customers) {
    sheet.addRow({
      isActive: c.isActive ? "true" : "false",
      internalCode: c.internalCode ?? "",
      identificationType: c.identificationType ?? "",
      identification: c.identification ?? "",
      name: c.name,
      tradeName: c.tradeName ?? "",
      email: c.email ?? "",
      phone: c.phone ?? "",
      address: c.address ?? "",
      country: c.country ?? "Ecuador",
      province: c.province ?? "",
      city: c.city ?? "",
      parish: c.parish ?? "",
      sector: c.sector ?? "",
      zone: c.zone ?? "",
      customerType: c.customerType ?? "",
      customerOrigin: c.customerOrigin ?? "",
      groupName: c.groupName ?? "",
      notes: c.notes ?? "",
      vendedor: c.assignedSellerId
        ? (sellerMap.get(c.assignedSellerId) ?? "—")
        : "",
      registro: dateFormatter.format(c.createdAt),
      estado: c.isActive ? "Activo" : "Inactivo",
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

  for (let i = 2; i <= customers.length + 1; i++) {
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
    ["Este archivo es compatible con Importar clientes de Facturom."],
    [],
    ["Las columnas vendedor, registro y estado son informativas y se ignoran al importar."],
    ["Puedes cargar este archivo en otra empresa/tenant autorizada."],
    ["Clientes con la misma identificación se omiten automáticamente (no se duplican)."],
  ]);
  instrSheet.getColumn(1).width = 80;

  if (params.get("format") === "csv") {
    const rows = sheet.getRows(2, customers.length)?.map(row => (row.values as unknown[]).slice(1)) ?? [];
    return new Response(new Uint8Array(csvBuffer(allHeaders, rows)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="customers.csv"', "X-Export-Count": String(customers.length) } });
  }
  const buffer = await workbook.xlsx.writeBuffer();
  const today = new Date().toISOString().slice(0, 10);
  return new Response(Buffer.from(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="facturom-clientes-${today}.xlsx"`,
      "X-Export-Count": String(customers.length),
    },
  });
  } catch (error) { return importErrorResponse(error); }
}

export const GET = withSupportAudit(GETHandler);
