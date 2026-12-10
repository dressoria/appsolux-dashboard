import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { createPurchaseDocument } from "./purchase-documents";

const MAX_XML_SIZE = 500_000;

export function sanitizePurchaseXmlInput(xml: string): string {
  if (xml.length > MAX_XML_SIZE) {
    throw new Error("XML excede el tamaño máximo permitido.");
  }
  let clean = xml.replace(/<!DOCTYPE[^>]*>/gi, "");
  clean = clean.replace(/<!ENTITY[^>]*>/gi, "");
  clean = clean.replace(/<\?[^?]*\?>/g, (match) =>
    match.startsWith("<?xml") ? match : "",
  );
  clean = clean.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[\da-fA-F]+;)\w+;/g, "");
  return clean;
}

export function unwrapAuthorizationEnvelope(xml: string): {
  innerXml: string;
  authorizationNumber: string | null;
  authorizationStatus: string | null;
  authorizationDate: string | null;
} {
  const authTag = extractTag(xml, "autorizacion");
  if (!authTag) {
    return { innerXml: xml, authorizationNumber: null, authorizationStatus: null, authorizationDate: null };
  }
  const number = extractTag(authTag, "numeroAutorizacion");
  const status = extractTag(authTag, "estado");
  const date = extractTag(authTag, "fechaAutorizacion");
  let inner = extractTag(authTag, "comprobante");
  if (inner) {
    inner = inner.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  }
  return {
    innerXml: inner || xml,
    authorizationNumber: number,
    authorizationStatus: status,
    authorizationDate: date,
  };
}

export type ParsedPurchaseXml = {
  accessKey: string | null;
  authorizationNumber: string | null;
  authorizationStatus: string | null;
  rucEmitter: string | null;
  legalName: string | null;
  tradeName: string | null;
  documentNumber: string | null;
  issueDate: string | null;
  buyerIdentification: string | null;
  documentType: string | null;
  codDoc: string | null;
  modifiedDocumentType: string | null;
  modifiedDocumentNumber: string | null;
  items: Array<{
    xmlProductCode: string | null;
    description: string;
    quantity: number;
    unitPrice: number;
    discountAmount: number;
    subtotal: number;
    taxRate: number;
    taxAmount: number;
    total: number;
  }>;
  withholdingItems: Array<{
    taxCode: string;
    percentageCode: string;
    taxBase: number;
    percentageRate: number;
    withheldAmount: number;
  }>;
  subtotal0: number;
  subtotal5: number;
  subtotal15: number;
  subtotalNoTax: number;
  subtotalExempt: number;
  ivaTotal: number;
  iceTotal: number;
  discountTotal: number;
  tipAmount: number;
  total: number;
  sriPaymentCode: string | null;
};

function extractTag(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`);
  const m = xml.match(re);
  return m?.[1]?.trim() ?? null;
}

function extractAllBlocks(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g");
  const results: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml)) !== null) {
    results.push(m[1]!);
  }
  return results;
}

export function parsePurchaseXml(xmlString: string): ParsedPurchaseXml {
  const envelope = unwrapAuthorizationEnvelope(xmlString);
  const xml = envelope.innerXml;

  const infoTributaria = extractTag(xml, "infoTributaria") ?? "";

  const accessKey = extractTag(infoTributaria, "claveAcceso");
  const rucEmitter = extractTag(infoTributaria, "ruc");
  const legalName = extractTag(infoTributaria, "razonSocial");
  const tradeName = extractTag(infoTributaria, "nombreComercial");
  const estab = extractTag(infoTributaria, "estab") ?? "";
  const ptoEmi = extractTag(infoTributaria, "ptoEmi") ?? "";
  const secuencial = extractTag(infoTributaria, "secuencial") ?? "";
  const documentNumber = `${estab}-${ptoEmi}-${secuencial}`;
  const codDoc = extractTag(infoTributaria, "codDoc");

  let documentType: string | null = null;
  if (codDoc === "01") documentType = "INVOICE";
  else if (codDoc === "04") documentType = "CREDIT_NOTE";
  else if (codDoc === "05") documentType = "DEBIT_NOTE";
  else if (codDoc === "03") documentType = "PURCHASE_SETTLEMENT";
  else if (codDoc === "06" || codDoc === "07") documentType = "OTHER";

  const isWithholding = codDoc === "07";

  const infoFactura = extractTag(xml, "infoFactura")
    ?? extractTag(xml, "infoLiquidacionCompra")
    ?? extractTag(xml, "infoNotaCredito")
    ?? extractTag(xml, "infoNotaDebito")
    ?? extractTag(xml, "infoCompRetencion")
    ?? extractTag(xml, "infoGuiaRemision")
    ?? "";
  const issueDate = extractTag(infoFactura, "fechaEmision");
  const buyerIdentification = extractTag(infoFactura, "identificacionComprador")
    ?? extractTag(infoFactura, "identificacionSujetoRetenido");
  const totalSinImpuestos = Number(extractTag(infoFactura, "totalSinImpuestos") ?? "0");
  const totalDescuento = Number(extractTag(infoFactura, "totalDescuento") ?? "0");
  const importeTotal = Number(extractTag(infoFactura, "importeTotal") ?? "0");
  const propina = Number(extractTag(infoFactura, "propina") ?? "0");

  let modifiedDocumentType: string | null = null;
  let modifiedDocumentNumber: string | null = null;
  if (codDoc === "04" || codDoc === "05") {
    const codDocMod = extractTag(infoFactura, "codDocModificado");
    modifiedDocumentNumber = extractTag(infoFactura, "numDocModificado");
    if (codDocMod === "01") modifiedDocumentType = "INVOICE";
    else if (codDocMod === "03") modifiedDocumentType = "PURCHASE_SETTLEMENT";
  }

  const totalImpuestos = extractTag(infoFactura, "totalConImpuestos") ?? "";
  const taxBlocks = extractAllBlocks(totalImpuestos, "totalImpuesto");
  let subtotal0 = 0;
  let subtotal5 = 0;
  let subtotal15 = 0;
  let subtotalNoTax = 0;
  let subtotalExempt = 0;
  let ivaTotal = 0;
  let iceTotal = 0;

  for (const block of taxBlocks) {
    const codigo = extractTag(block, "codigo") ?? "";
    const codigoPct = extractTag(block, "codigoPorcentaje") ?? "";
    const base = Number(extractTag(block, "baseImponible") ?? "0");
    const valor = Number(extractTag(block, "valor") ?? "0");

    if (codigo === "3") {
      iceTotal += valor;
      continue;
    }

    if (codigoPct === "0") subtotal0 += base;
    else if (codigoPct === "5") { subtotal5 += base; ivaTotal += valor; }
    else if (codigoPct === "2" || codigoPct === "4") { subtotal15 += base; ivaTotal += valor; }
    else if (codigoPct === "6") subtotalNoTax += base;
    else if (codigoPct === "7") subtotalExempt += base;
    else { subtotal15 += base; ivaTotal += valor; }
  }

  if (subtotal0 === 0 && subtotal15 === 0 && subtotal5 === 0 && totalSinImpuestos > 0) {
    subtotal0 = totalSinImpuestos;
  }

  const detalles = extractAllBlocks(xml, "detalle");
  const items = detalles.map((d) => {
    const xmlProductCode = extractTag(d, "codigoPrincipal");
    const desc = extractTag(d, "descripcion") ?? "";
    const qty = Number(extractTag(d, "cantidad") ?? "0");
    const price = Number(extractTag(d, "precioUnitario") ?? "0");
    const disc = Number(extractTag(d, "descuento") ?? "0");
    const sub = Number(extractTag(d, "precioTotalSinImpuesto") ?? "0");
    const impuesto = extractTag(d, "impuestos") ?? "";
    const taxBlock = extractTag(impuesto, "impuesto") ?? "";
    const tarifa = Number(extractTag(taxBlock, "tarifa") ?? "0");
    const taxAmt = Number(extractTag(taxBlock, "valor") ?? "0");
    return {
      xmlProductCode,
      description: desc,
      quantity: qty,
      unitPrice: price,
      discountAmount: disc,
      subtotal: sub,
      taxRate: tarifa,
      taxAmount: taxAmt,
      total: sub + taxAmt,
    };
  });

  const withholdingItems: ParsedPurchaseXml["withholdingItems"] = [];
  if (isWithholding) {
    const impuestos = extractAllBlocks(xml, "impuesto");
    for (const imp of impuestos) {
      const taxCode = extractTag(imp, "codigo") ?? "";
      const percentageCode = extractTag(imp, "codigoRetencion") ?? "";
      const taxBase = Number(extractTag(imp, "baseImponible") ?? "0");
      const percentageRate = Number(extractTag(imp, "porcentajeRetener") ?? "0");
      const withheldAmount = Number(extractTag(imp, "valorRetenido") ?? "0");
      withholdingItems.push({ taxCode, percentageCode, taxBase, percentageRate, withheldAmount });
    }
  }

  const pagos = extractTag(xml, "pagos") ?? "";
  const pagoBlock = extractTag(pagos, "pago") ?? "";
  const sriPaymentCode = extractTag(pagoBlock, "formaPago");

  const effectiveTotal = isWithholding && importeTotal === 0
    ? withholdingItems.reduce((sum, w) => sum + w.withheldAmount, 0)
    : importeTotal;

  return {
    accessKey,
    authorizationNumber: envelope.authorizationNumber ?? accessKey,
    authorizationStatus: envelope.authorizationStatus,
    rucEmitter,
    legalName,
    tradeName,
    documentNumber,
    issueDate,
    buyerIdentification,
    documentType,
    codDoc,
    modifiedDocumentType,
    modifiedDocumentNumber,
    items,
    withholdingItems,
    subtotal0,
    subtotal5,
    subtotal15,
    subtotalNoTax,
    subtotalExempt,
    ivaTotal,
    iceTotal,
    discountTotal: totalDescuento,
    tipAmount: propina,
    total: effectiveTotal,
    sriPaymentCode,
  };
}

export type ImportXmlResult =
  | { ok: true; purchaseDocumentId: string; inboxItemId: string }
  | { ok: false; error: string };

export async function importPurchaseXml(
  tenantId: string,
  createdByUserId: string,
  xmlString: string,
  tenantRuc?: string | null,
  options?: { origin?: "XML_IMPORT" | "SRI_SYNC" },
): Promise<ImportXmlResult> {
  const sanitized = sanitizePurchaseXmlInput(xmlString);
  const parsed = parsePurchaseXml(sanitized);

  if (parsed.buyerIdentification && tenantRuc) {
    if (parsed.buyerIdentification !== tenantRuc) {
      return {
        ok: false,
        error: `El RUC del receptor (${parsed.buyerIdentification}) no corresponde al tenant (${tenantRuc}).`,
      };
    }
  }

  const prisma = getPrismaClient();
  const origin = options?.origin ?? "XML_IMPORT";

  if (parsed.accessKey) {
    const existing = await prisma.purchaseDocument.findFirst({
      where: { tenantId, accessKey: parsed.accessKey },
      select: { id: true },
    });
    if (existing) {
      return { ok: false, error: "Este documento ya está registrado." };
    }
  }

  if (parsed.documentNumber && parsed.documentType && parsed.rucEmitter) {
    const byNumber = await prisma.purchaseDocument.findFirst({
      where: {
        tenantId,
        supplierDocumentNumber: parsed.documentNumber,
        documentType: parsed.documentType as "INVOICE",
        supplierIdentification: parsed.rucEmitter,
      },
      select: { id: true },
    });
    if (byNumber) {
      return { ok: false, error: "Este documento ya está registrado." };
    }
  }

  let supplierId: string | null = null;
  if (parsed.rucEmitter) {
    const supplier = await prisma.lightweightSupplier.findFirst({
      where: { tenantId, identification: parsed.rucEmitter },
      select: { id: true },
    });
    supplierId = supplier?.id ?? null;
  }

  let parsedDate: Date | null = null;
  if (parsed.issueDate) {
    const parts = parsed.issueDate.split("/");
    if (parts.length === 3) {
      parsedDate = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00-05:00`);
    }
  }

  let notes: string | null = null;
  if (parsed.modifiedDocumentNumber) {
    notes = `Modifica ${parsed.modifiedDocumentType === "INVOICE" ? "factura" : "documento"} ${parsed.modifiedDocumentNumber}`;
  }

  const purchaseDoc = await createPurchaseDocument({
    tenantId,
    createdByUserId,
    supplierId,
    documentType: (parsed.documentType as "INVOICE") ?? "INVOICE",
    supplierDocumentNumber: parsed.documentNumber,
    accessKey: parsed.accessKey,
    authorizationNumber: parsed.authorizationNumber,
    issueDate: parsedDate,
    subtotal0: parsed.subtotal0,
    subtotal15: parsed.subtotal15,
    subtotalNoTax: parsed.subtotalNoTax,
    subtotalExempt: parsed.subtotalExempt,
    iceTotal: parsed.iceTotal,
    ivaTotal: parsed.ivaTotal,
    discountTotal: parsed.discountTotal,
    tipAmount: parsed.tipAmount,
    total: parsed.total,
    sriPaymentCode: parsed.sriPaymentCode,
    status: parsed.accessKey ? "AUTHORIZED" : "REGISTERED",
    origin,
    supplierName: parsed.legalName,
    supplierIdentification: parsed.rucEmitter,
    notes,
    items: parsed.items.map((item) => ({
      xmlProductCode: item.xmlProductCode,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountAmount: item.discountAmount,
      taxRate: item.taxRate,
    })),
  });

  const inboxItem = await prisma.purchaseInboxItem.create({
    data: {
      tenantId,
      purchaseDocumentId: purchaseDoc.id,
      accessKey: parsed.accessKey,
      supplierName: parsed.legalName,
      supplierRuc: parsed.rucEmitter,
      documentNumber: parsed.documentNumber,
      documentType: parsed.documentType,
      issueDate: parsedDate,
      subtotal: parsed.subtotal0 + parsed.subtotal15,
      ivaTotal: parsed.ivaTotal,
      total: parsed.total,
      status: "REGISTERED",
      origin,
      processedAt: new Date(),
    },
  });

  return { ok: true, purchaseDocumentId: purchaseDoc.id, inboxItemId: inboxItem.id };
}
