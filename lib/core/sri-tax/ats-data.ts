import {
  isDefinitive,
  signedAmount,
  type TaxSnapshot,
  type TaxDocument,
} from "./types";
import { money, sum } from "./money";
import { validateTaxSnapshot } from "./tax-validations";
import {
  mapIdentificationType,
  mapDocumentTypeCode,
  inferSustentoTributario,
  defaultPaymentCode,
  sanitizeName,
  formatAtsDate,
  parseDocumentNumber,
} from "./ats-catalog";

export function documentTotals(documents: TaxDocument[]) {
  return {
    count: documents.length,
    base: money(sum(documents.map((d) => signedAmount(d, "base")))),
    iva: money(sum(documents.map((d) => signedAmount(d, "iva")))),
    total: money(sum(documents.map((d) => signedAmount(d, "total")))),
  };
}

export type AtsCompra = {
  codSustento: string;
  tpIdProv: string;
  idProv: string;
  tipoComprobante: string;
  denoProv: string;
  parteRel: string;
  fechaRegistro: string;
  establecimiento: string;
  puntoEmision: string;
  secuencial: string;
  fechaEmision: string;
  autorizacion: string;
  baseNoGraIva: string;
  baseImponible: string;
  baseImpGrav: string;
  baseImpExe: string;
  montoIce: string;
  montoIva: string;
  valorRetBienes: string;
  valorRetServicios: string;
  valRetServ100: string;
  pagoLocExt: string;
  formaPago: string[];
  air: { codRetAir: string; baseImpAir: string; porcentajeAir: string; valRetAir: string }[];
  retencion?: {
    estabRetencion1: string;
    ptoEmiRetencion1: string;
    secRetencion1: string;
    autRetencion1: string;
    fechaEmiRet1: string;
  };
  docModificado?: {
    docModificado: string;
    estabModificado: string;
    ptoEmiModificado: string;
    secModificado: string;
    autModificado: string;
  };
};

export type AtsVenta = {
  tpIdCliente: string;
  idCliente: string;
  denoCli: string;
  tipoComprobante: string;
  tipoEmision: string;
  numeroComprobantes: number;
  baseNoGraIva: string;
  baseImponible: string;
  baseImpGrav: string;
  montoIva: string;
  montoIce: string;
  valorRetIva: string;
  valorRetRenta: string;
  formaPago: string[];
};

export type AtsAnulado = {
  tipoComprobante: string;
  establecimiento: string;
  puntoEmision: string;
  secuencialInicio: string;
  secuencialFin: string;
  autorizacion: string;
};

export type AtsVentaEstablecimiento = {
  codEstab: string;
  ventasEstab: string;
  ivaComp: string;
};

function buildCompras(
  purchases: TaxDocument[],
  withholdings: TaxDocument[],
): AtsCompra[] {
  const result: AtsCompra[] = [];
  for (const d of purchases) {
    if (d.type === "WITHHOLDING") continue;
    const num = parseDocumentNumber(d.number);
    if (!num) continue;
    const sustento = d.sustentoTributario || inferSustentoTributario(d) || "01";
    const tpIdProv = mapIdentificationType(d.identificationType, d.identification);
    const fechaEmision = formatAtsDate(d.date);
    if (!fechaEmision || !d.identification || !d.authorization) continue;

    const matchingWithholdings = withholdings.filter((w) =>
      w.withholding.some((l) => l.purchaseNumber === d.number),
    );

    let retencion: AtsCompra["retencion"];
    const airLines: AtsCompra["air"] = [];

    if (matchingWithholdings.length > 0) {
      const w = matchingWithholdings[0];
      const wNum = parseDocumentNumber(w.number);
      const wDate = formatAtsDate(w.date);
      if (wNum && w.authorization && wDate) {
        retencion = {
          estabRetencion1: wNum.establecimiento,
          ptoEmiRetencion1: wNum.puntoEmision,
          secRetencion1: wNum.secuencial,
          autRetencion1: w.authorization,
          fechaEmiRet1: wDate,
        };
      }
      for (const wh of matchingWithholdings) {
        for (const line of wh.withholding) {
          if (line.purchaseNumber !== d.number) continue;
          if (line.type === "RENTA" || line.type === "IR") {
            airLines.push({
              codRetAir: line.code,
              baseImpAir: money(line.base),
              porcentajeAir: money(line.rate),
              valRetAir: money(line.amount),
            });
          }
        }
      }
    }

    let docModificado: AtsCompra["docModificado"];
    if ((d.type === "CREDIT_NOTE" || d.type === "DEBIT_NOTE") && d.relatedDocument) {
      const relNum = parseDocumentNumber(d.relatedDocument);
      if (relNum) {
        docModificado = {
          docModificado: d.type === "CREDIT_NOTE" ? "04" : "05",
          estabModificado: relNum.establecimiento,
          ptoEmiModificado: relNum.puntoEmision,
          secModificado: relNum.secuencial,
          autModificado: d.authorization,
        };
      }
    }

    const paymentCode = d.sriPaymentCode || defaultPaymentCode();

    result.push({
      codSustento: sustento,
      tpIdProv,
      idProv: d.identification,
      tipoComprobante: mapDocumentTypeCode(d),
      denoProv: sanitizeName(d.name),
      parteRel: "NO",
      fechaRegistro: fechaEmision,
      establecimiento: num.establecimiento,
      puntoEmision: num.puntoEmision,
      secuencial: num.secuencial,
      fechaEmision,
      autorizacion: d.authorization,
      baseNoGraIva: d.subtotalNoTax,
      baseImponible: d.subtotal0,
      baseImpGrav: d.subtotalGravado,
      baseImpExe: d.subtotalExempt,
      montoIce: d.ice,
      montoIva: d.iva,
      valorRetBienes: "0.00",
      valorRetServicios: "0.00",
      valRetServ100: "0.00",
      pagoLocExt: "01",
      formaPago: [paymentCode],
      air: airLines,
      retencion,
      docModificado,
    });
  }
  return result;
}

function buildVentas(sales: TaxDocument[]): AtsVenta[] {
  const grouped = new Map<string, TaxDocument[]>();
  for (const d of sales) {
    const clientId = d.identification || "9999999999999";
    const tipoComp = mapDocumentTypeCode(d);
    const tipoEmision = d.accessKey ? "E" : "F";
    const key = `${clientId}|${tipoComp}|${tipoEmision}`;
    const arr = grouped.get(key) || [];
    arr.push(d);
    grouped.set(key, arr);
  }
  const result: AtsVenta[] = [];
  for (const docs of grouped.values()) {
    const first = docs[0];
    const clientId = first.identification || "9999999999999";
    const tpIdCliente = mapIdentificationType(
      first.identificationType,
      clientId,
    );
    const baseNoGraIva = money(sum(docs.map((d) => d.subtotalNoTax)));
    const baseImponible = money(sum(docs.map((d) => d.subtotal0)));
    const baseImpGrav = money(sum(docs.map((d) => d.subtotalGravado)));
    const montoIva = money(sum(docs.map((d) => signedAmount(d, "iva"))));
    const montoIce = money(sum(docs.map((d) => d.ice)));

    const paymentCodes = [...new Set(docs.map((d) => d.sriPaymentCode || defaultPaymentCode()))];

    result.push({
      tpIdCliente,
      idCliente: clientId,
      denoCli: sanitizeName(first.name),
      tipoComprobante: mapDocumentTypeCode(first),
      tipoEmision: first.accessKey ? "E" : "F",
      numeroComprobantes: docs.length,
      baseNoGraIva,
      baseImponible,
      baseImpGrav,
      montoIva,
      montoIce,
      valorRetIva: "0.00",
      valorRetRenta: "0.00",
      formaPago: paymentCodes.length ? paymentCodes : [defaultPaymentCode()],
    });
  }
  return result;
}

function buildAnulados(cancelled: TaxDocument[]): AtsAnulado[] {
  const result: AtsAnulado[] = [];
  for (const d of cancelled) {
    if (d.direction !== "SALE") continue;
    const num = parseDocumentNumber(d.number);
    if (!num || !d.authorization) continue;
    result.push({
      tipoComprobante: mapDocumentTypeCode(d),
      establecimiento: num.establecimiento,
      puntoEmision: num.puntoEmision,
      secuencialInicio: num.secuencial,
      secuencialFin: num.secuencial,
      autorizacion: d.authorization,
    });
  }
  return result;
}

function buildVentasEstablecimiento(
  sales: TaxDocument[],
): AtsVentaEstablecimiento[] {
  const grouped = new Map<string, { ventas: string; iva: string }>();
  for (const d of sales) {
    const estab = d.establishment || "001";
    const prev = grouped.get(estab) || { ventas: "0.00", iva: "0.00" };
    grouped.set(estab, {
      ventas: money(sum([prev.ventas, signedAmount(d, "base")])),
      iva: money(sum([prev.iva, signedAmount(d, "iva")])),
    });
  }
  return [...grouped.entries()].map(([codEstab, v]) => ({
    codEstab,
    ventasEstab: v.ventas,
    ivaComp: v.iva,
  }));
}

export function buildAtsPeriodData(snapshot: TaxSnapshot) {
  const issues = validateTaxSnapshot(snapshot);
  const definitive = snapshot.documents.filter(isDefinitive);
  const sales = definitive.filter(
    (d) =>
      d.direction === "SALE" &&
      ["INVOICE", "CREDIT_NOTE", "DEBIT_NOTE"].includes(d.type),
  );
  const purchases = definitive.filter((d) => d.direction === "PURCHASE");
  const withholdings = definitive.filter(
    (d) => d.direction === "SALE" && d.type === "WITHHOLDING",
  );
  const cancelled = snapshot.documents.filter((d) => d.status === "CANCELLED");
  const hasInformation =
    sales.length + purchases.length + withholdings.length + cancelled.length >
    0;

  if (!hasInformation)
    issues.push({
      code: "ATS_NO_INFORMATION",
      severity: "WARNING",
      type: "ATS",
      document: null,
      description:
        "Sin transacciones definitivas registradas para este período.",
      action: "Revise la integridad de la información del período.",
      href: null,
    });

  const compras = buildCompras(purchases, withholdings);
  const ventas = buildVentas(sales);
  const anulados = buildAnulados(cancelled);
  const ventasEstablecimiento = buildVentasEstablecimiento(sales);

  return {
    period: snapshot.period,
    company: snapshot.profile,
    sales,
    purchases,
    withholdings,
    cancelled,
    compras,
    ventas,
    anulados,
    ventasEstablecimiento,
    totals: {
      sales: documentTotals(sales),
      purchases: documentTotals(purchases),
      withholdings: {
        count: withholdings.length,
        amount: withholdings.some((d) => !d.withholding.length)
          ? null
          : money(
              sum(
                withholdings.flatMap((d) => d.withholding.map((l) => l.amount)),
              ),
            ),
      },
      cancelled: { count: cancelled.length },
    },
    issues,
    hasInformation,
    catalogMappingStatus: "MAPPED" as string,
    domainStatus: issues.some((i) => i.severity === "ERROR")
      ? "DOMAIN_VALIDATION_ERROR"
      : "DOMAIN_VALIDATION_OK",
    xmlStatus: "XML_NOT_GENERATED" as string,
    xsdStatus: "XSD_VALIDATION_PENDING" as string,
  };
}
export type AtsPeriodData = ReturnType<typeof buildAtsPeriodData>;
