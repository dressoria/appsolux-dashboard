import "@/lib/security/server-only";
import { spawn } from "node:child_process";
import path from "node:path";
import type { AtsPeriodData, AtsCompra, AtsVenta, AtsAnulado, AtsVentaEstablecimiento } from "./ats-data";
import { money } from "./money";

export function escapeXml(value: string) {
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value))
    throw new Error("Caracteres XML inválidos.");
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function tag(name: string, value: string): string {
  return `<${name}>${escapeXml(value)}</${name}>`;
}

function buildCompraXml(c: AtsCompra): string {
  let xml = "<detalleCompras>";
  xml += tag("codSustento", c.codSustento);
  xml += tag("tpIdProv", c.tpIdProv);
  xml += tag("idProv", c.idProv);
  xml += tag("tipoComprobante", c.tipoComprobante);
  xml += tag("denoProv", c.denoProv);
  xml += tag("parteRel", c.parteRel);
  xml += tag("fechaRegistro", c.fechaRegistro);
  xml += tag("establecimiento", c.establecimiento);
  xml += tag("puntoEmision", c.puntoEmision);
  xml += tag("secuencial", c.secuencial);
  xml += tag("fechaEmision", c.fechaEmision);
  xml += tag("autorizacion", c.autorizacion);
  xml += tag("baseNoGraIva", c.baseNoGraIva);
  xml += tag("baseImponible", c.baseImponible);
  xml += tag("baseImpGrav", c.baseImpGrav);
  xml += tag("baseImpExe", c.baseImpExe);
  xml += tag("montoIce", c.montoIce);
  xml += tag("montoIva", c.montoIva);
  xml += tag("valorRetBienes", c.valorRetBienes);
  xml += tag("valorRetServicios", c.valorRetServicios);
  xml += tag("valRetServ100", c.valRetServ100);
  xml += `<pagoExterior>${tag("pagoLocExt", c.pagoLocExt)}${tag("aplicConvDobTrib", "NA")}${tag("pagExtSujRetNorLeg", "NA")}</pagoExterior>`;
  if (c.formaPago.length) {
    xml += "<formasDePago>";
    for (const fp of c.formaPago) xml += tag("formaPago", fp);
    xml += "</formasDePago>";
  }
  if (c.air.length) {
    xml += "<air>";
    for (const a of c.air) {
      xml += "<detalleAir>";
      xml += tag("codRetAir", a.codRetAir);
      xml += tag("baseImpAir", a.baseImpAir);
      xml += tag("porcentajeAir", a.porcentajeAir);
      xml += tag("valRetAir", a.valRetAir);
      xml += "</detalleAir>";
    }
    xml += "</air>";
  }
  if (c.retencion) {
    xml += tag("estabRetencion1", c.retencion.estabRetencion1);
    xml += tag("ptoEmiRetencion1", c.retencion.ptoEmiRetencion1);
    xml += tag("secRetencion1", c.retencion.secRetencion1);
    xml += tag("autRetencion1", c.retencion.autRetencion1);
    xml += tag("fechaEmiRet1", c.retencion.fechaEmiRet1);
  }
  if (c.docModificado) {
    xml += tag("docModificado", c.docModificado.docModificado);
    xml += tag("estabModificado", c.docModificado.estabModificado);
    xml += tag("ptoEmiModificado", c.docModificado.ptoEmiModificado);
    xml += tag("secModificado", c.docModificado.secModificado);
    xml += tag("autModificado", c.docModificado.autModificado);
  }
  xml += "</detalleCompras>";
  return xml;
}

function buildVentaXml(v: AtsVenta): string {
  let xml = "<detalleVentas>";
  xml += tag("tpIdCliente", v.tpIdCliente);
  xml += tag("idCliente", v.idCliente);
  xml += tag("denoCli", v.denoCli);
  xml += tag("tipoComprobante", v.tipoComprobante);
  xml += tag("tipoEmision", v.tipoEmision);
  xml += tag("numeroComprobantes", String(v.numeroComprobantes));
  xml += tag("baseNoGraIva", v.baseNoGraIva);
  xml += tag("baseImponible", v.baseImponible);
  xml += tag("baseImpGrav", v.baseImpGrav);
  xml += tag("montoIva", v.montoIva);
  xml += tag("montoIce", v.montoIce);
  xml += tag("valorRetIva", v.valorRetIva);
  xml += tag("valorRetRenta", v.valorRetRenta);
  if (v.formaPago.length) {
    xml += "<formasDePago>";
    for (const fp of v.formaPago) xml += tag("formaPago", fp);
    xml += "</formasDePago>";
  }
  xml += "</detalleVentas>";
  return xml;
}

function buildAnuladoXml(a: AtsAnulado): string {
  let xml = "<detalleAnulados>";
  xml += tag("tipoComprobante", a.tipoComprobante);
  xml += tag("establecimiento", a.establecimiento);
  xml += tag("puntoEmision", a.puntoEmision);
  xml += tag("secuencialInicio", a.secuencialInicio);
  xml += tag("secuencialFin", a.secuencialFin);
  xml += tag("autorizacion", a.autorizacion);
  xml += "</detalleAnulados>";
  return xml;
}

function buildVentaEstXml(v: AtsVentaEstablecimiento): string {
  return `<ventaEst>${tag("codEstab", v.codEstab)}${tag("ventasEstab", v.ventasEstab)}${tag("ivaComp", v.ivaComp)}</ventaEst>`;
}

export function buildAtsXml(data: AtsPeriodData): string {
  if (data.domainStatus !== "DOMAIN_VALIDATION_OK" || !data.company)
    throw new Error(
      "ATS_EXPORT_BLOCKED: Corrija los errores y complete el mapeo ATS antes de exportar.",
    );

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<iva>';
  xml += tag("TipoIDInformante", "R");
  xml += tag("IdInformante", data.company.ruc);
  xml += tag("razonSocial", data.company.legalName);
  xml += tag("Anio", String(data.period.year));
  xml += tag("Mes", String(data.period.month).padStart(2, "0"));

  if (data.period.frequency === "SEMIANNUAL")
    xml += tag("regimenMicroempresa", "SI");

  const numEstab = new Set<string>();
  for (const s of data.sales) {
    if (s.establishment) numEstab.add(s.establishment);
  }
  if (numEstab.size > 0)
    xml += tag("numEstabRuc", String(numEstab.size).padStart(3, "0"));

  xml += tag("totalVentas", money(data.totals.sales.base));
  xml += tag("codigoOperativo", "IVA");

  if (data.compras.length) {
    xml += "<compras>";
    for (const c of data.compras) xml += buildCompraXml(c);
    xml += "</compras>";
  }

  if (data.ventas.length) {
    xml += "<ventas>";
    for (const v of data.ventas) xml += buildVentaXml(v);
    xml += "</ventas>";
  }

  if (data.ventasEstablecimiento.length) {
    xml += "<ventasEstablecimiento>";
    for (const v of data.ventasEstablecimiento) xml += buildVentaEstXml(v);
    xml += "</ventasEstablecimiento>";
  }

  if (data.anulados.length) {
    xml += "<anulados>";
    for (const a of data.anulados) xml += buildAnuladoXml(a);
    xml += "</anulados>";
  }

  xml += "</iva>\n";
  return xml;
}

export async function validateAtsXsd(xml: string): Promise<{
  status: "XSD_VALIDATED" | "XSD_VALIDATION_ERROR" | "XSD_VALIDATION_PENDING";
  detail: string;
}> {
  const schema = path.join(process.cwd(), "lib/core/sri-tax/resources/at.xsd");
  return new Promise((resolve) => {
    const child = spawn(
      "xmllint",
      ["--nonet", "--noout", "--schema", schema, "-"],
      { stdio: ["pipe", "ignore", "pipe"], timeout: 10_000 },
    );
    let detail = "";
    child.stderr.on("data", (chunk: Buffer) => {
      if (detail.length < 4000) detail += chunk.toString();
    });
    child.stdin.on("error", () => {});
    child.on("error", () =>
      resolve({
        status: "XSD_VALIDATION_PENDING",
        detail: "Validador XSD no disponible en este entorno.",
      }),
    );
    child.on("close", (code) =>
      resolve({
        status:
          code === 0
            ? "XSD_VALIDATED"
            : code === 5 || detail.includes("failed to load external entity")
              ? "XSD_VALIDATION_PENDING"
              : "XSD_VALIDATION_ERROR",
        detail:
          code === 0
            ? "XML validado contra el esquema oficial descargado del SRI."
            : detail || "Validación XSD interrumpida.",
      }),
    );
    child.stdin.end(xml);
  });
}
