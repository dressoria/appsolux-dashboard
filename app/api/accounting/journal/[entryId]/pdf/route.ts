import { hasPermission } from "@/lib/auth/permissions";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import { getJournalEntryById } from "@/lib/core/accounting-journal";
import { getPrismaClient } from "@/lib/db/prisma";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const SOURCE_LABELS: Record<string, string> = {
  MANUAL: "Contabilidad",
  OPENING: "Apertura",
  SALE: "Ventas",
  PURCHASE: "Compras",
  TREASURY: "Tesorería",
  CLOSING: "Cierre",
  REVERSAL: "Reversión",
};

function fmt(val: unknown) {
  return Number(val).toLocaleString("es-EC", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ entryId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sesión requerida." }, { status: 401 });
  if (user.supportSession || !hasPermission(user, "erp:read")) {
    return NextResponse.json({ error: "Permiso contable requerido." }, { status: 403 });
  }
  const appTenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(appTenant.id, "accounting");
  if (gate) return NextResponse.json(gate.body, { status: gate.status });
  const { entryId } = await params;

  const entry = await getJournalEntryById(appTenant.id, entryId);
  if (!entry) return NextResponse.json({ error: "Asiento no encontrado." }, { status: 404 });

  const prisma = getPrismaClient();
  const tenant = await prisma.tenant.findUnique({
    where: { id: appTenant.id },
    select: { name: true, legalName: true, taxIdentificationValue: true },
  });

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width } = page.getSize();
  let y = page.getSize().height - 50;

  const drawText = (text: string, x: number, yPos: number, size = 10, bold = false) => {
    page.drawText(text, { x, y: yPos, size, font: bold ? fontBold : font, color: rgb(0, 0, 0) });
  };

  const companyName = tenant?.legalName || tenant?.name || appTenant.name;
  drawText(companyName, 50, y, 14, true);
  y -= 18;
  if (tenant?.taxIdentificationValue) {
    drawText(`RUC: ${tenant.taxIdentificationValue}`, 50, y, 9);
    y -= 14;
  }

  y -= 10;
  drawText("ASIENTO CONTABLE", 50, y, 12, true);
  y -= 20;

  const seq = entry.number.split("-").pop() ?? entry.number;
  drawText(`Registro: ${entry.number}`, 50, y, 10);
  drawText(`Secuencial: ${parseInt(seq, 10)}`, 300, y, 10);
  y -= 16;

  drawText(`Fecha: ${new Date(entry.date).toLocaleDateString("es-EC")}`, 50, y, 10);
  drawText(`Origen: ${SOURCE_LABELS[entry.sourceType] ?? entry.sourceType}`, 300, y, 10);
  y -= 16;

  const descText = entry.description.length > 80 ? entry.description.slice(0, 80) + "..." : entry.description;
  drawText(`Descripcion: ${descText}`, 50, y, 10);
  y -= 16;

  if (entry.sourceId) {
    drawText(`Referencia: ${entry.sourceId}`, 50, y, 10);
    y -= 16;
  }

  y -= 10;
  const colX = [50, 220, 310, 400, 490];
  const headers = ["Cuenta", "Debe", "Haber", "Proyecto", "Centro costo"];
  headers.forEach((h, i) => drawText(h, colX[i], y, 9, true));
  y -= 2;
  page.drawLine({ start: { x: 50, y }, end: { x: width - 50, y }, thickness: 0.5, color: rgb(0.5, 0.5, 0.5) });
  y -= 14;

  for (const line of entry.lines) {
    if (y < 80) break;
    const accountText = `${line.account.code} ${line.account.name}`;
    const truncated = accountText.length > 28 ? accountText.slice(0, 28) + "..." : accountText;
    drawText(truncated, colX[0], y, 8);
    drawText(fmt(line.debit), colX[1], y, 8);
    drawText(fmt(line.credit), colX[2], y, 8);
    drawText(line.project ? line.project.code : "-", colX[3], y, 8);
    drawText(line.costCenter ? line.costCenter.code : "-", colX[4], y, 8);
    y -= 14;
  }

  y -= 4;
  page.drawLine({ start: { x: 50, y }, end: { x: width - 50, y }, thickness: 0.5, color: rgb(0.5, 0.5, 0.5) });
  y -= 16;
  drawText("TOTALES", 50, y, 10, true);
  drawText(fmt(entry.totalDebit), colX[1], y, 10, true);
  drawText(fmt(entry.totalCredit), colX[2], y, 10, true);

  const pdfBytes = await pdfDoc.save();

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="asiento-${entry.number}.pdf"`,
    },
  });
}
