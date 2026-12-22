import "@/lib/security/server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import ExcelJS from "exceljs";
import { TAX_REPORT_FOOTER } from "./ats-summary";
import type { TalonResumen } from "./ats-talon-data";
import type { Iva104Report } from "./iva-104-report";

const shown = (value: string | null) => value ?? "No disponible";

function padCol(label: string, value: string, width = 20) {
  return `${label.padEnd(width)} ${value}`;
}

export function talonSummaryLines(t: TalonResumen) {
  const lines: string[] = [
    "Facturom — Talón resumen ATS",
    "",
    t.company?.legalName ?? "Empresa por completar",
    `RUC: ${t.company?.ruc ?? "Por completar"}`,
    `Dirección: ${shown(t.company?.address ?? null)}`,
    `Período: ${t.period.label} · ${t.period.frequency === "MONTHLY" ? "Mensual" : "Semestral"}`,
    "",
    "═══ VENTAS ═══",
    "Resumen de ventas y otras operaciones",
    padCol("Descripción", "Bruto          Neto           Impuesto"),
  ];
  for (const r of t.ventas.resumen)
    lines.push(
      `${r.isTotal ? ">> " : "   "}${padCol(
        `${r.description} ${r.casilleros ? `[${r.casilleros}]` : ""}`,
        `${r.bruto.padStart(14)} ${r.neto.padStart(14)} ${r.impuesto.padStart(14)}`,
        50,
      )}`,
    );
  lines.push(
    `Comprobantes emitidos: ${t.ventas.emitidos}  |  Anulados: ${t.ventas.anulados}  |  Pendientes: ${t.ventas.pendientes}`,
  );
  if (t.ventas.retencionesIva.length) {
    lines.push("", "Retenciones de IVA (emitidas)");
    for (const r of t.ventas.retencionesIva)
      lines.push(`   ${r.porcentaje.padEnd(10)} Base: ${r.base}  Retenido: ${r.retenido}`);
  }
  if (t.ventas.retencionesFuente.length) {
    lines.push("", "Retenciones en la fuente (informativa)");
    for (const r of t.ventas.retencionesFuente)
      lines.push(`   ${r.codigo.padEnd(8)} ${r.descripcion.padEnd(40)} Base: ${r.baseImponible}  Retenido: ${r.valorRetenido}`);
  }
  if (t.ventas.sinDatosRetenciones)
    lines.push("   Retenciones recibidas: consulte SRI en línea.");

  lines.push("", "═══ COMPRAS ═══", "Resumen de adquisiciones y pagos del período");
  lines.push(padCol("Descripción", "Bruto          Neto           Impuesto"));
  for (const r of t.compras.resumen)
    lines.push(
      `${r.isTotal ? ">> " : "   "}${padCol(
        `${r.description} ${r.casilleros ? `[${r.casilleros}]` : ""}`,
        `${r.bruto.padStart(14)} ${r.neto.padStart(14)} ${r.impuesto.padStart(14)}`,
        50,
      )}`,
    );
  lines.push(
    `Comprobantes recibidos: ${t.compras.recibidos}  |  Notas de crédito: ${t.compras.notasCredito}`,
  );
  if (t.compras.retencionesIva.length) {
    lines.push("", "Retenciones de IVA emitidas");
    for (const r of t.compras.retencionesIva)
      lines.push(`   ${r.porcentaje.padEnd(10)} Base: ${r.base}  Retenido: ${r.retenido}`);
  }

  lines.push("", "═══ RETENCIÓN EN LA FUENTE ═══");
  if (t.retencionesFuente.rows.length) {
    lines.push(padCol("Código   Descripción", "Base imponible  Valor retenido", 50));
    for (const r of t.retencionesFuente.rows)
      lines.push(`   ${r.codigo.padEnd(8)} ${r.descripcion.padEnd(40)} ${r.baseImponible.padStart(14)} ${r.valorRetenido.padStart(14)}`);
    lines.push(`>> Total${" ".repeat(42)} ${t.retencionesFuente.totalBase.padStart(14)} ${t.retencionesFuente.totalRetenido.padStart(14)}`);
  } else lines.push("   Sin retenciones en la fuente registradas en el período.");

  lines.push("", "═══ GASTOS RESUMEN ═══");
  const rCols = t.gastosResumen.rateColumns.map((r) => `${r}%`);
  const header = `${"Cuenta".padEnd(25)} ${rCols.map((c) => c.padStart(12)).join("")}${"No obj.".padStart(12)}${"Exento".padStart(12)}${"IVA".padStart(12)}${"Total".padStart(14)}`;
  lines.push(header);
  for (const row of t.gastosResumen.rows) {
    const vals = t.gastosResumen.rateColumns
      .map((r) => (row.byRate[r] ?? "0.00").padStart(12))
      .join("");
    lines.push(
      `${row.cuenta.padEnd(25)} ${vals}${row.noObjeto.padStart(12)}${row.exento.padStart(12)}${row.iva.padStart(12)}${row.total.padStart(14)}`,
    );
  }
  const tot = t.gastosResumen.totals;
  const totVals = t.gastosResumen.rateColumns
    .map((r) => (tot.byRate[r] ?? "0.00").padStart(12))
    .join("");
  lines.push(
    `>> ${"Total".padEnd(22)} ${totVals}${tot.noObjeto.padStart(12)}${tot.exento.padStart(12)}${tot.iva.padStart(12)}${tot.total.padStart(14)}`,
  );

  lines.push(
    "",
    `Validación: ${t.domainStatus} | XML: ${t.xmlStatus} | XSD: ${t.xsdStatus}`,
    TAX_REPORT_FOOTER,
  );
  return lines;
}

export function ivaReportLines(report: Iva104Report) {
  return [
    "Facturom — Reporte IVA 104 · ESTIMADO",
    report.nature,
    report.company?.legalName ?? "Empresa por completar",
    `RUC: ${report.company?.ruc ?? "Por completar"}`,
    `Período: ${report.period.label}`,
    `Completitud: ${report.completeness.percentage}% (${report.completeness.factors.filter((f) => f.complete).length}/${report.completeness.factors.length} controles)`,
    "A. Resumen de ventas / B. Resumen de compras y gastos",
    "Casilleros | Concepto | Bruto | Neto | IVA",
    ...report.rows.map(
      (r) =>
        `${r.codes.join("/")} | ${r.label}${r.manual ? " (Dato manual)" : ""}${r.complete ? "" : " (Por clasificar; importes de casillero desconocidos)"} | ${shown(r.gross)} | ${shown(r.net)} | ${shown(r.iva)}`,
    ),
    `Total ventas registradas: Base ${report.sales.base} | IVA ${report.sales.iva}`,
    `Total compras registradas: Base ${report.purchases.base} | IVA ${report.purchases.iva}`,
    "C. Resumen de impuesto — ESTIMADO",
    `IVA generado registrado: ${report.tax.generatedIva}`,
    `IVA crédito potencial clasificado: ${report.tax.potentialCredit}`,
    `564 Crédito aplicable (Dato manual): ${shown(report.tax.applicableCredit)}`,
    `601 Impuesto causado estimado: ${shown(report.tax.causedTax)}`,
    `605 Crédito compras anterior (Dato manual): ${shown(report.tax.previousPurchasesCredit)}`,
    `606 Crédito retenciones anterior (Dato manual): ${shown(report.tax.previousWithholdingsCredit)}`,
    `Crédito disponible estimado: ${shown(report.tax.availableCredit)}`,
    `609 Retenciones recibidas: ${shown(report.tax.receivedWithholdings)}`,
    `Subtotal parcial antes de retenciones y ajustes: ${shown(report.tax.preliminarySubtotal)}`,
    `Subtotal a pagar: ${shown(report.tax.subtotal)}`,
    `Total estimado: ${shown(report.tax.totalEstimated)}`,
    "D. Operaciones por clasificar / observaciones",
    ...report.unclassified.map(
      (d) => `${d.number ?? d.id}: Base ${d.base} | IVA ${d.iva}`,
    ),
    ...report.observations,
    `Casilleros pendientes de clasificación o cálculo: ${report.pendingBoxes.join(", ")}`,
    ...report.issues.map((i) => `${i.severity} ${i.code}: ${i.description}`),
    TAX_REPORT_FOOTER,
  ];
}

export async function taxReportPdf(lines: string[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(lines[0]);
  pdf.setAuthor("Facturom");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  let page = pdf.addPage(),
    y = page.getHeight() - 45;
  for (const original of lines) {
    // StandardFonts is WinAnsi; preserve common Spanish characters, replace only
    // unsupported code points so an unusual company name cannot break the export.
    const safe = [...original]
      .map((c) => {
        try {
          font.encodeText(c);
          return c;
        } catch {
          return "?";
        }
      })
      .join("");
    const words = safe.split(/\s+/);
    const wrapped: string[] = [];
    let line = "";
    for (const word of words) {
      if (
        font.widthOfTextAtSize(`${line} ${word}`, 9) > page.getWidth() - 90 &&
        line
      ) {
        wrapped.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    wrapped.push(line);
    for (const text of wrapped) {
      if (y < 45) {
        page = pdf.addPage();
        y = page.getHeight() - 45;
      }
      page.drawText(text, {
        x: 45,
        y,
        font,
        size: 9,
        color: rgb(0.1, 0.16, 0.24),
      });
      y -= 14;
    }
    y -= 5;
  }
  return pdf.save();
}

export async function ivaReportXlsx(report: Iva104Report) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Facturom";
  const sheet = workbook.addWorksheet("IVA 104 apoyo");
  sheet.columns = [
    { width: 25 },
    { width: 70 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
  ];
  sheet.addRow(["Facturom · Reporte de apoyo IVA 104 · ESTIMADO"]);
  sheet.addRow([
    report.company?.legalName ?? "Por completar",
    report.company?.ruc ?? "Por completar",
    report.period.label,
  ]);
  sheet.addRow(["Completitud", `${report.completeness.percentage}%`]);
  sheet.addRow(["Casilleros", "Concepto", "Valor bruto", "Valor neto", "IVA"]);
  // Decimal amounts are written as text to preserve the exact service values.
  for (const r of report.rows)
    sheet.addRow([
      r.codes.join("/"),
      `${r.label}${r.manual ? " · Dato manual" : ""}`,
      r.gross ?? "Por clasificar",
      r.net ?? "Por clasificar",
      r.iva ?? "Por clasificar",
    ]);
  const details = workbook.addWorksheet("Detalle y observaciones");
  details.columns = [{ width: 130 }];
  for (const line of ivaReportLines(report)) details.addRow([line]);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}
