import { decimal, money, sum } from "./money";
import type { AtsPeriodData } from "./ats-data";
import type { TaxDocument, TaxIssue } from "./types";
import { signedAmount } from "./types";

export type TalonRow = {
  description: string;
  casilleros: string;
  bruto: string;
  neto: string;
  impuesto: string;
  isTotal?: boolean;
};

export type RetencionIvaRow = {
  porcentaje: string;
  base: string;
  retenido: string;
};

export type RetencionFuenteRow = {
  codigo: string;
  descripcion: string;
  baseImponible: string;
  valorRetenido: string;
};

export type GastoRow = {
  cuenta: string;
  byRate: Record<string, string>;
  noObjeto: string;
  exento: string;
  iva: string;
  total: string;
  isTotal?: boolean;
};

export type TalonResumen = {
  company: {
    ruc: string;
    legalName: string;
    address: string | null;
    regime: string | null;
  } | null;
  period: AtsPeriodData["period"];

  ventas: {
    resumen: TalonRow[];
    emitidos: number;
    anulados: number;
    pendientes: number;
    retencionesIva: RetencionIvaRow[];
    retencionesFuente: RetencionFuenteRow[];
    sinDatosRetenciones: boolean;
  };

  compras: {
    resumen: TalonRow[];
    recibidos: number;
    notasCredito: number;
    retencionesIva: RetencionIvaRow[];
  };

  retencionesFuente: {
    rows: RetencionFuenteRow[];
    totalBase: string;
    totalRetenido: string;
  };

  gastosResumen: {
    rateColumns: string[];
    rows: GastoRow[];
    totals: GastoRow;
  };

  domainStatus: string;
  xmlStatus: string;
  xsdStatus: string;
  canDownloadXml: boolean;
  issues: TaxIssue[];
};

function signedLines(
  docs: TaxDocument[],
  ratePred: (rate: string) => boolean,
) {
  return docs.flatMap((d) =>
    d.lines
      .filter((l) => ratePred(l.rate))
      .map((l) => ({
        base: money(decimal(l.base).mul(d.type === "CREDIT_NOTE" ? -1 : 1)),
        iva: money(decimal(l.iva).mul(d.type === "CREDIT_NOTE" ? -1 : 1)),
      })),
  );
}

function bruto(docs: TaxDocument[], ratePred: (rate: string) => boolean) {
  const noCN = docs.filter((d) => d.type !== "CREDIT_NOTE");
  return money(
    sum(noCN.flatMap((d) => d.lines.filter((l) => ratePred(l.rate)).map((l) => l.base))),
  );
}

function neto(docs: TaxDocument[], ratePred: (rate: string) => boolean) {
  return money(sum(signedLines(docs, ratePred).map((l) => l.base)));
}

function iva(docs: TaxDocument[], ratePred: (rate: string) => boolean) {
  return money(sum(signedLines(docs, ratePred).map((l) => l.iva)));
}

function signedField(docs: TaxDocument[], field: "subtotalNoTax" | "subtotalExempt") {
  return money(
    sum(docs.map((d) => money(decimal(d[field]).mul(d.type === "CREDIT_NOTE" ? -1 : 1)))),
  );
}

function brutoField(docs: TaxDocument[], field: "subtotalNoTax" | "subtotalExempt") {
  return money(sum(docs.filter((d) => d.type !== "CREDIT_NOTE").map((d) => d[field])));
}

const isPositive = (rate: string) => decimal(rate).gt(0);
const isZero = (rate: string) => decimal(rate).isZero();

function buildVentasTab(
  sales: TaxDocument[],
  cancelled: TaxDocument[],
  withholdings: TaxDocument[],
): TalonResumen["ventas"] {
  const rows: TalonRow[] = [];

  const gBruto = bruto(sales, isPositive);
  const gNeto = neto(sales, isPositive);
  const gIva = iva(sales, isPositive);

  if (!decimal(gBruto).isZero() || !decimal(gNeto).isZero())
    rows.push({
      description: "Ventas gravadas tarifa diferente de 0%",
      casilleros: "401/411/421",
      bruto: gBruto,
      neto: gNeto,
      impuesto: gIva,
    });

  const zBruto = bruto(sales, isZero);
  const zNeto = neto(sales, isZero);

  if (!decimal(zBruto).isZero() || !decimal(zNeto).isZero())
    rows.push({
      description: "Ventas tarifa 0%",
      casilleros: "403/413",
      bruto: zBruto,
      neto: zNeto,
      impuesto: "0.00",
    });

  rows.push({
    description: "Total ventas",
    casilleros: "",
    bruto: money(sum([gBruto, zBruto])),
    neto: money(sum([gNeto, zNeto])),
    impuesto: gIva,
    isTotal: true,
  });

  const cancelledSales = cancelled.filter((d) => d.direction === "SALE");
  const emitidos = sales.filter((d) => d.type !== "CREDIT_NOTE").length;

  const ivaRecibidas: RetencionIvaRow[] = [];
  const fuenteRecibidas: RetencionFuenteRow[] = [];
  let sinDatos = true;

  for (const w of withholdings) {
    for (const l of w.withholding) {
      if (l.type === "IVA") {
        const existing = ivaRecibidas.find((r) => r.porcentaje === l.rate);
        if (existing) {
          existing.base = money(sum([existing.base, l.base]));
          existing.retenido = money(sum([existing.retenido, l.amount]));
        } else {
          ivaRecibidas.push({ porcentaje: l.rate, base: l.base, retenido: l.amount });
        }
        sinDatos = false;
      } else if (l.type === "RENTA" || l.type === "IR") {
        const existing = fuenteRecibidas.find((r) => r.codigo === l.code);
        if (existing) {
          existing.baseImponible = money(sum([existing.baseImponible, l.base]));
          existing.valorRetenido = money(sum([existing.valorRetenido, l.amount]));
        } else {
          fuenteRecibidas.push({
            codigo: l.code,
            descripcion: l.description ?? `Código ${l.code}`,
            baseImponible: l.base,
            valorRetenido: l.amount,
          });
          sinDatos = false;
        }
      }
    }
  }

  ivaRecibidas.sort((a, b) => Number(a.porcentaje) - Number(b.porcentaje));
  fuenteRecibidas.sort((a, b) => a.codigo.localeCompare(b.codigo));

  return {
    resumen: rows,
    emitidos,
    anulados: cancelledSales.length,
    pendientes: 0,
    retencionesIva: ivaRecibidas,
    retencionesFuente: fuenteRecibidas,
    sinDatosRetenciones: sinDatos,
  };
}

function buildComprasTab(
  purchases: TaxDocument[],
  withholdings: TaxDocument[],
): TalonResumen["compras"] {
  const rows: TalonRow[] = [];

  const gBruto = bruto(purchases, isPositive);
  const gNeto = neto(purchases, isPositive);
  const gIva = iva(purchases, isPositive);

  if (!decimal(gBruto).isZero() || !decimal(gNeto).isZero())
    rows.push({
      description: "Adquisiciones y pagos gravados tarifa diferente de 0%",
      casilleros: "500/510/520",
      bruto: gBruto,
      neto: gNeto,
      impuesto: gIva,
    });

  const zBruto = bruto(purchases, isZero);
  const zNeto = neto(purchases, isZero);

  if (!decimal(zBruto).isZero() || !decimal(zNeto).isZero())
    rows.push({
      description: "Adquisiciones tarifa 0%",
      casilleros: "507/517",
      bruto: zBruto,
      neto: zNeto,
      impuesto: "0.00",
    });

  const noBruto = brutoField(purchases, "subtotalNoTax");
  const noNeto = signedField(purchases, "subtotalNoTax");

  if (!decimal(noBruto).isZero() || !decimal(noNeto).isZero())
    rows.push({
      description: "Adquisiciones no objeto de IVA",
      casilleros: "531/541",
      bruto: noBruto,
      neto: noNeto,
      impuesto: "0.00",
    });

  const exBruto = brutoField(purchases, "subtotalExempt");
  const exNeto = signedField(purchases, "subtotalExempt");

  if (!decimal(exBruto).isZero() || !decimal(exNeto).isZero())
    rows.push({
      description: "Adquisiciones exentas de IVA",
      casilleros: "532/542",
      bruto: exBruto,
      neto: exNeto,
      impuesto: "0.00",
    });

  rows.push({
    description: "Total adquisiciones y pagos",
    casilleros: "",
    bruto: money(sum([gBruto, zBruto, noBruto, exBruto])),
    neto: money(sum([gNeto, zNeto, noNeto, exNeto])),
    impuesto: gIva,
    isTotal: true,
  });

  const recibidos = purchases.filter((d) => d.type !== "CREDIT_NOTE").length;
  const notasCredito = purchases.filter((d) => d.type === "CREDIT_NOTE").length;

  const ivaByRate = new Map<string, { base: string[]; amount: string[] }>();
  for (const w of withholdings)
    for (const l of w.withholding)
      if (l.type === "IVA") {
        const g = ivaByRate.get(l.rate) ?? { base: [], amount: [] };
        g.base.push(l.base);
        g.amount.push(l.amount);
        ivaByRate.set(l.rate, g);
      }

  const retencionesIva: RetencionIvaRow[] = [...ivaByRate.entries()]
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([rate, g]) => ({
      porcentaje: `${rate}%`,
      base: money(sum(g.base)),
      retenido: money(sum(g.amount)),
    }));

  return { resumen: rows, recibidos, notasCredito, retencionesIva };
}

function buildRetencionesFuenteTab(
  withholdings: TaxDocument[],
): TalonResumen["retencionesFuente"] {
  const byCode = new Map<
    string,
    { descripcion: string; base: string[]; amount: string[] }
  >();
  for (const w of withholdings)
    for (const l of w.withholding)
      if (l.type === "RENTA" || l.type === "IR") {
        const g = byCode.get(l.code) ?? {
          descripcion: l.description ?? `Código ${l.code}`,
          base: [],
          amount: [],
        };
        g.base.push(l.base);
        g.amount.push(l.amount);
        byCode.set(l.code, g);
      }

  const rows: RetencionFuenteRow[] = [...byCode.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([code, g]) => ({
      codigo: code,
      descripcion: g.descripcion,
      baseImponible: money(sum(g.base)),
      valorRetenido: money(sum(g.amount)),
    }));

  return {
    rows,
    totalBase: money(sum(rows.map((r) => r.baseImponible))),
    totalRetenido: money(sum(rows.map((r) => r.valorRetenido))),
  };
}

function normalizeRate(rate: string): string {
  return decimal(rate).round().toFixed(0);
}

function buildGastosResumenTab(
  purchases: TaxDocument[],
): TalonResumen["gastosResumen"] {
  const standardRates = ["0", "5", "8", "12", "13", "15"];
  const detectedRates = new Set<string>();
  for (const d of purchases)
    for (const l of d.lines) detectedRates.add(normalizeRate(l.rate));

  const rateColumns = [
    ...new Set([...standardRates, ...detectedRates]),
  ].sort((a, b) => Number(a) - Number(b));

  const categories = new Map<string, TaxDocument[]>();
  for (const d of purchases) {
    const cat = d.categoryName ?? "Sin categoría";
    const arr = categories.get(cat) ?? [];
    arr.push(d);
    categories.set(cat, arr);
  }

  const rows: GastoRow[] = [];

  for (const [cat, docs] of [...categories.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const byRate: Record<string, string> = {};
    for (const rate of rateColumns) {
      byRate[rate] = money(
        sum(
          docs.flatMap((d) =>
            d.lines
              .filter((l) => normalizeRate(l.rate) === rate)
              .map((l) =>
                money(decimal(l.base).mul(d.type === "CREDIT_NOTE" ? -1 : 1)),
              ),
          ),
        ),
      );
    }
    const noObjeto = signedField(docs, "subtotalNoTax");
    const exento = signedField(docs, "subtotalExempt");
    const ivaTotal = money(sum(docs.map((d) => signedAmount(d, "iva"))));
    const total = money(
      sum([...Object.values(byRate), noObjeto, exento, ivaTotal]),
    );
    rows.push({ cuenta: cat, byRate, noObjeto, exento, iva: ivaTotal, total });
  }

  const totals: GastoRow = {
    cuenta: "Total",
    byRate: Object.fromEntries(
      rateColumns.map((r) => [r, money(sum(rows.map((row) => row.byRate[r])))]),
    ),
    noObjeto: money(sum(rows.map((row) => row.noObjeto))),
    exento: money(sum(rows.map((row) => row.exento))),
    iva: money(sum(rows.map((row) => row.iva))),
    total: money(sum(rows.map((row) => row.total))),
    isTotal: true,
  };

  return { rateColumns, rows, totals };
}

export function buildTalonResumen(ats: AtsPeriodData): TalonResumen {
  const errors = ats.issues.filter((i) => i.severity === "ERROR");
  const canDownloadXml =
    !errors.length &&
    ats.domainStatus === "DOMAIN_VALIDATION_OK" &&
    ats.xmlStatus === "XML_GENERATED" &&
    ats.xsdStatus === "XSD_VALIDATED";

  return {
    company: ats.company
      ? {
          ruc: ats.company.ruc,
          legalName: ats.company.legalName,
          address: ats.company.address ?? null,
          regime: ats.company.regime,
        }
      : null,
    period: ats.period,
    ventas: buildVentasTab(ats.sales, ats.cancelled, ats.withholdings),
    compras: buildComprasTab(ats.purchases, ats.withholdings),
    retencionesFuente: buildRetencionesFuenteTab(ats.withholdings),
    gastosResumen: buildGastosResumenTab(ats.purchases),
    domainStatus: ats.domainStatus,
    xmlStatus: ats.xmlStatus,
    xsdStatus: ats.xsdStatus,
    canDownloadXml,
    issues: ats.issues,
  };
}
