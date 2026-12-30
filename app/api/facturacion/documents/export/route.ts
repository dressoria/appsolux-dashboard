import { NextRequest, NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { deflateRawSync } from "zlib";

import {
  queryDocumentsForExport,
  type DocumentExportItem,
  type DocumentQueryFilters,
} from "@/lib/core/billing/billing-documents-query";
import { generatePdfTable } from "@/lib/core/pdf-table";
import { requireDashboardSession } from "@/lib/core/require-dashboard-session";
import { readAuthorizedXml } from "@/lib/core/sri-authorized-xml-storage";
import { getPrismaClient } from "@/lib/db/prisma";

function dateValue(value: string | null, end = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}-05:00`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function dateLabel(v: string | null) {
  if (!v) return "—";
  return new Date(v).toLocaleDateString("es-EC", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function numberFormat(v: string | number) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

function buildFilters(url: URL): DocumentQueryFilters {
  return {
    type: url.searchParams.get("type") ?? undefined,
    search: url.searchParams.get("q") ?? undefined,
    from: dateValue(url.searchParams.get("from")) ?? undefined,
    to: dateValue(url.searchParams.get("to"), true) ?? undefined,
    sriStatus: url.searchParams.get("sriStatus") ?? undefined,
    paymentStatus: url.searchParams.get("paymentStatus") ?? undefined,
    paymentMethod: url.searchParams.get("paymentMethod") ?? undefined,
    establishmentId: url.searchParams.get("establishmentId") ?? undefined,
    issuePointId: url.searchParams.get("issuePointId") ?? undefined,
    sort: (url.searchParams.get("sort") as "date" | "total") ?? "date",
  };
}

// ── ZIP helpers (minimal ZIP builder using Node.js zlib) ─────────────────────

type ZipEntry = { name: string; content: Buffer };

function buildZip(entries: ZipEntry[]): Buffer {
  const centralDirEntries: Buffer[] = [];
  const localParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.content);
    const crc = crc32(entry.content);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // sig
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(entry.content.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);

    const localHeader = Buffer.concat([local, nameBuffer, compressed]);
    localParts.push(localHeader);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0, 8); // flags
    central.writeUInt16LE(8, 10); // deflate
    central.writeUInt16LE(0, 12); // mod time
    central.writeUInt16LE(0, 14); // mod date
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(entry.content.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt16LE(0, 30); // extra field length
    central.writeUInt16LE(0, 32); // comment length
    central.writeUInt16LE(0, 34); // disk start
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42);
    centralDirEntries.push(Buffer.concat([central, nameBuffer]));

    offset += localHeader.length;
  }

  const centralDir = Buffer.concat(centralDirEntries);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); // disk
  eocd.writeUInt16LE(0, 6); // disk with central dir
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function crc32(buf: Buffer): number {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (~crc) >>> 0;
}

// ── XLSX builder ─────────────────────────────────────────────────────────────

const TEXT_FMT: Partial<ExcelJS.Style> = { numFmt: "@" };

async function buildXlsx(
  items: DocumentExportItem[],
  profile: { legalName: string | null; ruc: string | null } | null,
  tenantName: string,
  from: string | null,
  to: string | null,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Facturom";

  const headerFill: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000345" } };
  const headerFont: Partial<ExcelJS.Font> = { bold: true, color: { argb: "FFFFFFFF" }, size: 9 };
  const headerAlign: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle", wrapText: true };
  const headerBorder: Partial<ExcelJS.Borders> = {
    bottom: { style: "thin", color: { argb: "FF000345" } },
  };

  // ── Sheet 1: Detalle ────────────────────────────────────────────────────
  const ws = wb.addWorksheet("Detalle");
  const companyName = profile?.legalName ?? tenantName;
  const ruc = profile?.ruc ?? "—";

  const titleRow = ws.addRow([companyName]);
  titleRow.font = { bold: true, size: 14, color: { argb: "FF000345" } };
  ws.mergeCells("A1:H1");

  const rucRow = ws.addRow([`RUC: ${ruc}`]);
  rucRow.font = { size: 10, color: { argb: "FF666666" } };
  ws.mergeCells("A2:H2");

  const dateRange = `Desde: ${from ?? "inicio"} — Hasta: ${to ?? "actual"} — Generado: ${new Date().toLocaleDateString("es-EC")}`;
  const rangeRow = ws.addRow([dateRange]);
  rangeRow.font = { size: 9, color: { argb: "FF999999" } };
  ws.mergeCells("A3:H3");

  ws.addRow([]);

  const colDefs: Array<{ header: string; key: string; width: number; style?: Partial<ExcelJS.Style> }> = [
    { header: "Fecha emisión", key: "fecha", width: 14, style: TEXT_FMT },
    { header: "Tipo documento", key: "tipo", width: 16, style: TEXT_FMT },
    { header: "Número", key: "numero", width: 24, style: TEXT_FMT },
    { header: "Establecimiento", key: "establecimiento", width: 14, style: TEXT_FMT },
    { header: "Punto emisión", key: "puntoEmision", width: 14, style: TEXT_FMT },
    { header: "Cliente", key: "cliente", width: 32, style: TEXT_FMT },
    { header: "Identificación", key: "identificacion", width: 18, style: TEXT_FMT },
    { header: "Forma de pago", key: "formaPago", width: 24, style: TEXT_FMT },
    { header: "Código SRI pago", key: "codigoPago", width: 14, style: TEXT_FMT },
    { header: "Subtotal 0%", key: "subtotal0", width: 14 },
    { header: "Subtotal IVA", key: "subtotalIva", width: 14 },
    { header: "Subtotal no objeto", key: "subtotalNoObjeto", width: 16 },
    { header: "Subtotal exento", key: "subtotalExento", width: 14 },
    { header: "Descuento", key: "descuento", width: 14 },
    { header: "Subtotal", key: "subtotal", width: 14 },
    { header: "IVA 0%", key: "iva0", width: 12 },
    { header: "IVA 12%", key: "iva12", width: 12 },
    { header: "IVA 15%", key: "iva15", width: 12 },
    { header: "Total IVA", key: "totalIva", width: 14 },
    { header: "Total", key: "total", width: 14 },
    { header: "Estado pago", key: "estadoPago", width: 14, style: TEXT_FMT },
    { header: "Estado SRI", key: "estadoSri", width: 16, style: TEXT_FMT },
    { header: "Estado anulación", key: "estadoAnulacion", width: 18, style: TEXT_FMT },
    { header: "Número autorización", key: "autorizacion", width: 50, style: TEXT_FMT },
    { header: "Clave acceso", key: "claveAcceso", width: 52, style: TEXT_FMT },
    { header: "Fecha autorización", key: "fechaAutorizacion", width: 18, style: TEXT_FMT },
    { header: "Ambiente", key: "ambiente", width: 14, style: TEXT_FMT },
    { header: "Firmado", key: "firmado", width: 10, style: TEXT_FMT },
    { header: "Enviado SRI", key: "enviadoSri", width: 12, style: TEXT_FMT },
    { header: "Autorizado", key: "autorizado", width: 12, style: TEXT_FMT },
    { header: "Enviado cliente", key: "enviadoCliente", width: 14, style: TEXT_FMT },
    { header: "XML disponible", key: "xmlDisponible", width: 14, style: TEXT_FMT },
    { header: "Doc. relacionado", key: "docRelacionado", width: 24, style: TEXT_FMT },
    { header: "Detalle ítems", key: "items", width: 40, style: TEXT_FMT },
    { header: "Motivo rechazo", key: "motivoRechazo", width: 40, style: TEXT_FMT },
    { header: "ID venta", key: "idVenta", width: 36, style: TEXT_FMT },
    { header: "ID documento SRI", key: "idSri", width: 36, style: TEXT_FMT },
  ];

  ws.columns = colDefs.map((c) => ({ width: c.width, style: c.style }));
  const hRow = ws.addRow(colDefs.map((c) => c.header));
  hRow.eachCell((cell) => {
    cell.fill = headerFill;
    cell.font = headerFont;
    cell.alignment = headerAlign;
    cell.border = headerBorder;
  });

  for (const item of items) {
    const tb = item.taxBreakdown;
    const findTax = (cats: string[]) => tb.filter((t) => cats.includes(t.category)).reduce((s, t) => s + Number(t.taxableBase), 0);
    const findTaxAmt = (rate: string) => tb.filter((t) => t.rate === rate).reduce((s, t) => s + Number(t.taxAmount), 0);

    ws.addRow([
      dateLabel(item.issuedAt),
      item.documentType,
      item.displayNumber ?? "—",
      item.establishmentCode ?? "—",
      item.issuePointCode ?? "—",
      item.customerName ?? "Consumidor Final",
      item.customerIdentification ?? "—",
      item.paymentMethodLabel ?? "—",
      item.sriPaymentCode ?? "—",
      findTax(["IVA 0%"]),
      findTax(["IVA"]),
      findTax(["No objeto de IVA"]),
      findTax(["Exento de IVA"]),
      Number(item.discountTotal),
      Number(item.subtotal),
      findTaxAmt("0"),
      findTaxAmt("12"),
      findTaxAmt("15"),
      Number(item.taxTotal),
      Number(item.total),
      item.paymentStatusLabel ?? "—",
      item.sriStatusLabel ?? "—",
      item.cancellationStatusLabel ?? "—",
      item.authorizationNumber ?? "—",
      item.accessKey ?? "—",
      item.authorizationDate ? dateLabel(item.authorizationDate) : "—",
      item.environment === "1" ? "Pruebas" : item.environment === "2" ? "Producción" : "—",
      item.isSigned ? "Sí" : "No",
      item.isSentToSri ? "Sí" : "No",
      item.isAuthorized ? "Sí" : "No",
      item.isSentToClient ? "Sí" : "No",
      item.hasAuthorizedXml ? "Sí" : "No",
      item.relatedDocument ?? "—",
      item.itemsSummary ?? "—",
      item.rejectionMessage ?? "—",
      item.saleId ?? "—",
      item.sriDocumentId ?? "—",
    ]);
  }

  const dataStart = 5;
  const dataEnd = dataStart + items.length;
  ws.autoFilter = { from: `A${dataStart}`, to: `AK${dataEnd}` };
  ws.views = [{ state: "frozen", ySplit: dataStart, xSplit: 0 }];

  // ── Sheet 2: Resumen ────────────────────────────────────────────────────
  const sumWs = wb.addWorksheet("Resumen");

  const sumTitle = sumWs.addRow(["RESUMEN DE DOCUMENTOS"]);
  sumTitle.font = { bold: true, size: 14, color: { argb: "FF000345" } };
  sumWs.mergeCells("A1:B1");

  sumWs.addRow([]);
  const infoRows: [string, string | number][] = [
    ["Empresa", companyName],
    ["RUC", ruc],
    ["Período desde", from ?? "Todos"],
    ["Período hasta", to ?? "Todos"],
    ["Generado", new Date().toLocaleDateString("es-EC", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })],
  ];

  for (const [label, value] of infoRows) {
    const r = sumWs.addRow([label, value]);
    r.getCell(1).font = { bold: true, size: 10 };
    r.getCell(2).font = { size: 10 };
  }

  sumWs.addRow([]);
  const countHeader = sumWs.addRow(["CONTEO POR TIPO", "Cantidad"]);
  countHeader.eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; cell.alignment = headerAlign; });

  const counts = [
    ["Total documentos", items.length],
    ["Facturas", items.filter((i) => i.documentType === "Factura").length],
    ["Recibos", items.filter((i) => i.documentType === "Recibo").length],
    ["Notas de crédito", items.filter((i) => i.documentType === "Nota de crédito").length],
    ["Notas de débito", items.filter((i) => i.documentType === "Nota de débito").length],
  ] as const;
  for (const [label, count] of counts) sumWs.addRow([label, count]);

  sumWs.addRow([]);
  const statusHeader = sumWs.addRow(["CONTEO POR ESTADO SRI", "Cantidad"]);
  statusHeader.eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; cell.alignment = headerAlign; });

  const statuses = [
    ["Autorizados", items.filter((i) => i.sriStatus === "AUTHORIZED").length],
    ["Pendientes", items.filter((i) => i.sriStatus && ["DRAFT", "READY_FOR_TESTING", "SIGNED", "SENT"].includes(i.sriStatus)).length],
    ["Rechazados", items.filter((i) => i.sriStatus === "REJECTED").length],
    ["Anulados", items.filter((i) => i.sriStatus === "CANCELLED" || i.documentStatus === "canceled").length],
  ] as const;
  for (const [label, count] of statuses) sumWs.addRow([label, count]);

  sumWs.addRow([]);
  const fiscalHeader = sumWs.addRow(["TOTALES FISCALES", "Monto"]);
  fiscalHeader.eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; cell.alignment = headerAlign; });

  const totalSub = items.reduce((s, i) => s + Number(i.subtotal), 0);
  const totalDisc = items.reduce((s, i) => s + Number(i.discountTotal), 0);
  const totalTax = items.reduce((s, i) => s + Number(i.taxTotal), 0);
  const totalGrand = items.reduce((s, i) => s + Number(i.total), 0);

  const fiscals: [string, number][] = [
    ["Subtotal", totalSub],
    ["Descuentos", totalDisc],
    ["Total IVA", totalTax],
    ["Total general", totalGrand],
  ];
  for (const [label, amount] of fiscals) {
    const r = sumWs.addRow([label, amount]);
    r.getCell(2).numFmt = "#,##0.00";
  }

  sumWs.getColumn(1).width = 28;
  sumWs.getColumn(2).width = 20;

  // ── Sheet 3: Desglose IVA ──────────────────────────────────────────────
  const ivaWs = wb.addWorksheet("Desglose IVA");

  const ivaTitle = ivaWs.addRow(["DESGLOSE DE IVA"]);
  ivaTitle.font = { bold: true, size: 14, color: { argb: "FF000345" } };
  ivaWs.mergeCells("A1:F1");
  ivaWs.addRow([]);

  const ivaHeaders = ["Tarifa", "Base imponible", "IVA facturas", "IVA NC (resta)", "IVA ND (suma)", "IVA neto"];
  const ivaHRow = ivaWs.addRow(ivaHeaders);
  ivaHRow.eachCell((cell) => { cell.fill = headerFill; cell.font = headerFont; cell.alignment = headerAlign; });

  const ivaMap = new Map<string, { base: number; tax: number; cnTax: number; dnTax: number }>();
  for (const item of items) {
    const isValid = item.sriStatus === "AUTHORIZED" || (!item.sriDocumentId && item.documentStatus !== "canceled");
    const isRejected = item.sriStatus === "REJECTED" || item.sriStatus === "CANCELLED" || item.documentStatus === "canceled";
    if (!isValid || isRejected) continue;

    const isCN = item.documentType === "Nota de crédito";
    const isDN = item.documentType === "Nota de débito";
    for (const tb of item.taxBreakdown) {
      const entry = ivaMap.get(tb.rate) ?? { base: 0, tax: 0, cnTax: 0, dnTax: 0 };
      if (isCN) {
        entry.cnTax += Number(tb.taxAmount);
      } else if (isDN) {
        entry.dnTax += Number(tb.taxAmount);
      } else {
        entry.base += Number(tb.taxableBase);
        entry.tax += Number(tb.taxAmount);
      }
      ivaMap.set(tb.rate, entry);
    }
  }

  for (const [rate, v] of Array.from(ivaMap.entries()).sort((a, b) => a[0].localeCompare(b[0]))) {
    const r = ivaWs.addRow([
      rate === "0" ? "0%" : rate === "NO_OBJETO" ? "No objeto" : rate === "EXENTO" ? "Exento" : `${rate}%`,
      v.base,
      v.tax,
      v.cnTax,
      v.dnTax,
      v.tax - v.cnTax + v.dnTax,
    ]);
    for (let c = 2; c <= 6; c++) r.getCell(c).numFmt = "#,##0.00";
  }

  const netRow = ivaWs.addRow([
    "TOTAL",
    Array.from(ivaMap.values()).reduce((s, v) => s + v.base, 0),
    Array.from(ivaMap.values()).reduce((s, v) => s + v.tax, 0),
    Array.from(ivaMap.values()).reduce((s, v) => s + v.cnTax, 0),
    Array.from(ivaMap.values()).reduce((s, v) => s + v.dnTax, 0),
    Array.from(ivaMap.values()).reduce((s, v) => s + (v.tax - v.cnTax + v.dnTax), 0),
  ]);
  netRow.font = { bold: true };
  for (let c = 2; c <= 6; c++) netRow.getCell(c).numFmt = "#,##0.00";

  ivaWs.getColumn(1).width = 16;
  for (let c = 2; c <= 6; c++) ivaWs.getColumn(c).width = 18;

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}

// ── PDF builder ──────────────────────────────────────────────────────────────

async function buildPdf(
  items: DocumentExportItem[],
  profile: { legalName: string | null; ruc: string | null } | null,
  tenantName: string,
  from: string | null,
  to: string | null,
): Promise<Uint8Array> {
  const totalAmount = items.reduce((s, i) => s + Number(i.total), 0);
  return generatePdfTable({
    title: "REPORTE DE DOCUMENTOS",
    subtitle:
      `${profile?.legalName ?? tenantName} · RUC: ${profile?.ruc ?? "—"} · ` +
      `Generado: ${new Date().toLocaleDateString("es-EC")} · ` +
      `Rango: ${from ?? "inicio"} a ${to ?? "actual"} · ` +
      `Documentos: ${items.length} · Total: $${totalAmount.toFixed(2)}`,
    landscape: true,
    columns: [
      { header: "Fecha", key: "fecha", width: 55 },
      { header: "Tipo", key: "tipo", width: 50 },
      { header: "Número", key: "numero", width: 90 },
      { header: "Cliente", key: "cliente", width: 105 },
      { header: "Identificación", key: "id", width: 60 },
      { header: "F. pago", key: "fpago", width: 55 },
      { header: "Subtotal", key: "subtotal", width: 48, align: "right" },
      { header: "Desc.", key: "descuento", width: 42, align: "right" },
      { header: "IVA", key: "iva", width: 42, align: "right" },
      { header: "Total", key: "total", width: 50, align: "right" },
      { header: "Pago", key: "estado", width: 45 },
      { header: "SRI", key: "sri", width: 50 },
      { header: "Autorización", key: "auth", width: 70 },
    ],
    rows: items.map((item) => ({
      fecha: dateLabel(item.issuedAt),
      tipo: item.documentType,
      numero: item.displayNumber ?? "—",
      cliente: (item.customerName ?? "Consumidor Final").substring(0, 24),
      id: item.customerIdentification ?? "—",
      fpago: (item.paymentMethodLabel ?? "—").substring(0, 14),
      subtotal: `$${numberFormat(item.subtotal)}`,
      descuento: Number(item.discountTotal) > 0 ? `$${numberFormat(item.discountTotal)}` : "—",
      iva: `$${numberFormat(item.taxTotal)}`,
      total: `$${numberFormat(item.total)}`,
      estado: item.paymentStatusLabel ?? "—",
      sri: item.sriStatusLabel ?? "—",
      auth: item.authorizationNumber ? item.authorizationNumber.substring(0, 18) + "…" : "—",
    })),
  });
}

// ── XML / ZIP builder ────────────────────────────────────────────────────────

async function buildXmlExport(items: DocumentExportItem[]): Promise<{ buffer: Buffer; isSingle: boolean; count: number }> {
  const xmlItems = items.filter((i) => i.hasAuthorizedXml && i.authorizedXmlStorageKey);

  if (xmlItems.length === 0) {
    return { buffer: Buffer.from(""), isSingle: false, count: 0 };
  }

  if (xmlItems.length === 1) {
    try {
      const xml = await readAuthorizedXml(xmlItems[0].authorizedXmlStorageKey!);
      return { buffer: Buffer.from(xml, "utf8"), isSingle: true, count: 1 };
    } catch {
      return { buffer: Buffer.from(""), isSingle: false, count: 0 };
    }
  }

  const entries: ZipEntry[] = [];
  let loadedCount = 0;

  for (const item of xmlItems) {
    try {
      const xml = await readAuthorizedXml(item.authorizedXmlStorageKey!);
      const name = `${item.displayNumber?.replace(/\//g, "-") ?? item.id}.xml`;
      entries.push({ name, content: Buffer.from(xml, "utf8") });
      loadedCount++;
    } catch {
      // skip unavailable XMLs
    }
  }

  if (entries.length === 0) {
    return { buffer: Buffer.from(""), isSingle: false, count: 0 };
  }

  const indexLines = entries.map((e, i) => `${i + 1}. ${e.name}`);
  entries.unshift({
    name: "indice.txt",
    content: Buffer.from(
      `Exportación XML Facturom\n` +
      `Fecha: ${new Date().toLocaleDateString("es-EC")}\n` +
      `Documentos: ${loadedCount}\n\n` +
      indexLines.join("\n") + "\n",
      "utf8",
    ),
  });

  return { buffer: buildZip(entries), isSingle: false, count: loadedCount };
}

// ── Main handler ─────────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  const { tenant } = await requireDashboardSession();
  const prisma = getPrismaClient();
  const url = request.nextUrl;

  const filters = buildFilters(url);

  if (url.searchParams.get("countOnly") === "1") {
    const { queryDocumentsCount } = await import("@/lib/core/billing/billing-documents-query");
    const count = await queryDocumentsCount(tenant.id, filters);
    return NextResponse.json({ count });
  }

  const format = url.searchParams.get("format") ?? "excel";
  const from = url.searchParams.get("from") ?? null;
  const to = url.searchParams.get("to") ?? null;

  const [profile, items] = await Promise.all([
    prisma.sriTaxpayerProfile.findUnique({
      where: { tenantId: tenant.id },
      select: { legalName: true, ruc: true },
    }),
    queryDocumentsForExport(tenant.id, filters),
  ]);

  const fileDate = `${from ?? "all"}_${to ?? "all"}`;

  if (format === "pdf") {
    const pdfBytes = await buildPdf(items, profile, tenant.name, from, to);
    return new NextResponse(Buffer.from(pdfBytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="documentos_${fileDate}.pdf"`,
        "X-Export-Count": String(items.length),
      },
    });
  }

  if (format === "xml") {
    const { buffer, isSingle, count } = await buildXmlExport(items);

    if (count === 0) {
      return NextResponse.json(
        { error: "No hay documentos XML autorizados disponibles para exportar." },
        { status: 404 },
      );
    }

    if (isSingle) {
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "application/xml",
          "Content-Disposition": `attachment; filename="documento_autorizado.xml"`,
          "X-Export-Count": "1",
        },
      });
    }

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="documentos_xml_${fileDate}.zip"`,
        "X-Export-Count": String(count),
      },
    });
  }

  // Default: Excel
  const xlsxBuffer = await buildXlsx(items, profile, tenant.name, from, to);

  return new NextResponse(new Uint8Array(xlsxBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="documentos_${fileDate}.xlsx"`,
      "X-Export-Count": String(items.length),
    },
  });
}
