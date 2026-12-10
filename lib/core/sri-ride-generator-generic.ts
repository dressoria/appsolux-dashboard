import "@/lib/security/server-only";

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { PDFFont, PDFPage } from "pdf-lib";
import type { ParsedAuthorizedSriDocument } from "./sri-authorized-xml-parser-generic";
import type { RideLogoInput } from "./sri-ride-generator";

function pdfY(H: number, fromTop: number): number {
  return H - fromTop;
}

function drawText(
  page: PDFPage,
  font: PDFFont,
  text: string,
  x: number,
  fromTop: number,
  size: number,
  H: number,
) {
  page.drawText(text, { x, y: pdfY(H, fromTop), size, font, color: rgb(0.08, 0.08, 0.08) });
}

function drawLabel(
  page: PDFPage,
  fontBold: PDFFont,
  fontRegular: PDFFont,
  label: string,
  value: string,
  x: number,
  fromTop: number,
  H: number,
  labelSize = 8,
  valueSize = 9,
) {
  page.drawText(label, { x, y: pdfY(H, fromTop), size: labelSize, font: fontBold, color: rgb(0.35, 0.35, 0.35) });
  page.drawText(value, { x, y: pdfY(H, fromTop + 12), size: valueSize, font: fontRegular, color: rgb(0.08, 0.08, 0.08) });
}

export async function generateGenericRidePdf(
  parsed: ParsedAuthorizedSriDocument,
  logo: RideLogoInput | null,
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4
  const W = 595;
  const H = 842;

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let yTop = 40;

  // Logo
  if (logo?.bytes) {
    try {
      const img = logo.mimeType.includes("png")
        ? await pdfDoc.embedPng(logo.bytes)
        : await pdfDoc.embedJpg(logo.bytes);
      const scale = Math.min(80 / img.width, 60 / img.height, 1);
      page.drawImage(img, { x: 30, y: pdfY(H, yTop + 60), width: img.width * scale, height: img.height * scale });
    } catch {
      // skip logo on error
    }
  }

  // Document type header
  page.drawText(parsed.document.typeLabel, {
    x: 130,
    y: pdfY(H, yTop + 5),
    size: 14,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });

  page.drawText(`No. ${parsed.document.number}`, {
    x: 130,
    y: pdfY(H, yTop + 22),
    size: 11,
    font: fontRegular,
    color: rgb(0.08, 0.08, 0.08),
  });

  // Authorization info (right side)
  const rX = 360;
  drawLabel(page, fontBold, fontRegular, "No. AUTORIZACIÓN", parsed.authorization.number, rX, yTop, H);
  drawLabel(page, fontBold, fontRegular, "FECHA AUTORIZACIÓN", parsed.authorization.date, rX, yTop + 28, H);
  drawLabel(page, fontBold, fontRegular, "AMBIENTE", parsed.authorization.environmentLabel, rX, yTop + 56, H);

  yTop += 90;

  // Separator
  page.drawLine({ start: { x: 30, y: pdfY(H, yTop) }, end: { x: W - 30, y: pdfY(H, yTop) }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
  yTop += 10;

  // Emitter info
  drawLabel(page, fontBold, fontRegular, "RAZÓN SOCIAL", parsed.emitter.legalName, 30, yTop, H);
  if (parsed.emitter.tradeName) {
    drawLabel(page, fontBold, fontRegular, "NOMBRE COMERCIAL", parsed.emitter.tradeName, 300, yTop, H);
  }
  yTop += 30;
  drawLabel(page, fontBold, fontRegular, "RUC", parsed.emitter.ruc, 30, yTop, H);
  drawLabel(page, fontBold, fontRegular, "DIRECCIÓN MATRIZ", parsed.emitter.dirMatriz || "—", 200, yTop, H);
  yTop += 30;
  if (parsed.emitter.dirEstablecimiento) {
    drawLabel(page, fontBold, fontRegular, "DIRECCIÓN ESTABLECIMIENTO", parsed.emitter.dirEstablecimiento, 30, yTop, H);
    yTop += 30;
  }

  // Separator
  page.drawLine({ start: { x: 30, y: pdfY(H, yTop) }, end: { x: W - 30, y: pdfY(H, yTop) }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
  yTop += 10;

  // Counterpart info
  drawLabel(page, fontBold, fontRegular, parsed.counterpart.label.toUpperCase(), parsed.counterpart.name, 30, yTop, H);
  drawLabel(page, fontBold, fontRegular, "IDENTIFICACIÓN", parsed.counterpart.identification, 350, yTop, H);
  yTop += 30;

  // Document details
  drawLabel(page, fontBold, fontRegular, "FECHA DE EMISIÓN", parsed.document.issueDate, 30, yTop, H);
  if (parsed.totals.importeTotal !== "0.00") {
    drawLabel(page, fontBold, fontRegular, "VALOR TOTAL", `$ ${parsed.totals.importeTotal}`, 300, yTop, H);
  }
  yTop += 30;

  // Separator
  page.drawLine({ start: { x: 30, y: pdfY(H, yTop) }, end: { x: W - 30, y: pdfY(H, yTop) }, thickness: 0.5, color: rgb(0.75, 0.75, 0.75) });
  yTop += 15;

  // Access key
  drawText(page, fontBold, "CLAVE DE ACCESO", 30, yTop, 8, H);
  yTop += 14;
  drawText(page, fontRegular, parsed.authorization.accessKey, 30, yTop, 9, H);
  yTop += 20;

  // Obligado contabilidad / RIMPE
  if (parsed.emitter.obligadoContabilidad) {
    drawLabel(page, fontBold, fontRegular, "OBLIGADO A LLEVAR CONTABILIDAD", parsed.emitter.obligadoContabilidad, 30, yTop, H);
    yTop += 25;
  }
  if (parsed.emitter.contribuyenteRimpe) {
    drawLabel(page, fontBold, fontRegular, "CONTRIBUYENTE RÉGIMEN RIMPE", parsed.emitter.contribuyenteRimpe, 30, yTop, H);
    yTop += 25;
  }

  // Footer
  const footerY = 30;
  page.drawText("Documento electrónico autorizado por el SRI", {
    x: 30,
    y: footerY,
    size: 7,
    font: fontRegular,
    color: rgb(0.5, 0.5, 0.5),
  });
  page.drawText("Generado por Facturom — facturom.com", {
    x: W - 200,
    y: footerY,
    size: 7,
    font: fontRegular,
    color: rgb(0.5, 0.5, 0.5),
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}
