import "@/lib/security/server-only";

import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";

// ── Types ────────────────────────────────────────────────────────────────────

export type ParsedSalesXml = {
  accessKey: string | null;
  rucEmitter: string | null;
  legalName: string | null;
  documentNumber: string | null;
  documentType: "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE" | null;
  issueDate: string | null;
  customerIdentificationType: string | null;
  customerIdentification: string | null;
  customerName: string | null;
  subtotal: number;
  taxTotal: number;
  total: number;
  modifiedDocumentType: string | null;
  modifiedDocumentNumber: string | null;
  items: Array<{
    productCode: string | null;
    productName: string | null;
    quantity: number;
    unitPrice: number;
    discountAmount: number;
    subtotal: number;
    taxRate: number;
    taxAmount: number;
    total: number;
  }>;
  authorizationStatus: string | null;
  authorizationNumber: string | null;
  authorizationDate: string | null;
};

export type SalesXmlImportResult = {
  ok: boolean;
  externalDocumentId?: string;
  error: string;
};

export type SalesXmlImportOptions = {
  batchId?: string;
  importMode?: "HISTORICAL" | "MIGRATION" | "NEW_SALE";
  strictIssuerValidation?: boolean;
};

export type BatchXmlFileResult = {
  fileName: string;
  ok: boolean;
  documentId?: string;
  error?: string;
};

export type BatchXmlResult = {
  imported: number;
  skipped: number;
  errors: Array<{ fileName: string; error: string }>;
  results: BatchXmlFileResult[];
};

// ── XML Security ─────────────────────────────────────────────────────────────

const MAX_XML_BYTES = 512_000; // 500 KB

export class XmlSanitizeError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export function sanitizeXmlInput(xml: string): string {
  if (Buffer.byteLength(xml, "utf8") > MAX_XML_BYTES) {
    throw new XmlSanitizeError("El XML excede el tamaño máximo permitido (500 KB).");
  }

  let cleaned = xml;
  cleaned = cleaned.replace(/<!DOCTYPE[^>]*(?:\[[^\]]*\])?[^>]*>/gi, "");
  cleaned = cleaned.replace(/<!ENTITY[^>]*>/gi, "");
  cleaned = cleaned.replace(/<\?(?!xml\s)[^?]*\?>/gi, "");
  cleaned = cleaned.replace(/&(?!amp;|lt;|gt;|apos;|quot;|#\d+;|#x[0-9a-fA-F]+;)[a-zA-Z_][\w.-]*;/g, "");

  return cleaned;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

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

function mapCodDocToType(codDoc: string | null): ParsedSalesXml["documentType"] {
  if (codDoc === "01") return "INVOICE";
  if (codDoc === "04") return "CREDIT_NOTE";
  if (codDoc === "05") return "DEBIT_NOTE";
  return null;
}

function mapIdType(tipoId: string | null): string | null {
  if (tipoId === "04") return "CEDULA";
  if (tipoId === "05") return "RUC";
  if (tipoId === "06") return "PASAPORTE";
  if (tipoId === "07") return "CONSUMIDOR_FINAL";
  if (tipoId === "08") return "FOREIGN_ID";
  return tipoId;
}

function parseEcDate(dateStr: string | null): Date | null {
  if (!dateStr) return null;

  // DD/MM/YYYY
  const dmyMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmyMatch) {
    const d = new Date(`${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}T00:00:00-05:00`);
    return isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY HH:MM:SS (authorization dates)
  const dtMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (dtMatch) {
    const d = new Date(`${dtMatch[3]}-${dtMatch[2]}-${dtMatch[1]}T${dtMatch[4]}:${dtMatch[5]}:${dtMatch[6]}-05:00`);
    return isNaN(d.getTime()) ? null : d;
  }

  // ISO fallback
  const isoDate = new Date(dateStr);
  return isNaN(isoDate.getTime()) ? null : isoDate;
}

// ── Authorization Wrapper ────────────────────────────────────────────────────

export type SriAuthorizationInfo = {
  authorizationStatus: string | null;
  authorizationNumber: string | null;
  authorizationDate: string | null;
  innerComprobante: string | null;
  isWrapped: boolean;
};

export function extractSriAuthorization(xmlContent: string): SriAuthorizationInfo {
  const sanitized = sanitizeXmlInput(xmlContent);
  const autorizacion = extractTag(sanitized, "autorizacion");
  if (!autorizacion) {
    return {
      authorizationStatus: null,
      authorizationNumber: null,
      authorizationDate: null,
      innerComprobante: null,
      isWrapped: false,
    };
  }
  return {
    authorizationStatus: extractTag(autorizacion, "estado"),
    authorizationNumber: extractTag(autorizacion, "numeroAutorizacion"),
    authorizationDate: extractTag(autorizacion, "fechaAutorizacion"),
    innerComprobante: extractTag(autorizacion, "comprobante"),
    isWrapped: true,
  };
}

function unwrapAuthorization(xml: string): {
  innerXml: string;
  authorizationStatus: string | null;
  authorizationNumber: string | null;
  authorizationDate: string | null;
} {
  const autorizacion = extractTag(xml, "autorizacion");
  if (!autorizacion) {
    return { innerXml: xml, authorizationStatus: null, authorizationNumber: null, authorizationDate: null };
  }

  const estado = extractTag(autorizacion, "estado");
  const numero = extractTag(autorizacion, "numeroAutorizacion");
  const fecha = extractTag(autorizacion, "fechaAutorizacion");

  const comprobante = extractTag(autorizacion, "comprobante");
  const innerXml = comprobante ?? xml;

  return {
    innerXml,
    authorizationStatus: estado,
    authorizationNumber: numero,
    authorizationDate: fecha,
  };
}

// ── Parser ───────────────────────────────────────────────────────────────────

export function parseSalesXml(xmlString: string): ParsedSalesXml {
  const sanitized = sanitizeXmlInput(xmlString);

  const { innerXml, authorizationStatus, authorizationNumber, authorizationDate } =
    unwrapAuthorization(sanitized);

  const infoTributaria = extractTag(innerXml, "infoTributaria") ?? "";

  const accessKey = extractTag(infoTributaria, "claveAcceso");
  const rucEmitter = extractTag(infoTributaria, "ruc");
  const legalName = extractTag(infoTributaria, "razonSocial");
  const estab = extractTag(infoTributaria, "estab") ?? "";
  const ptoEmi = extractTag(infoTributaria, "ptoEmi") ?? "";
  const secuencial = extractTag(infoTributaria, "secuencial") ?? "";
  const documentNumber = `${estab}-${ptoEmi}-${secuencial}`;
  const codDoc = extractTag(infoTributaria, "codDoc");
  const documentType = mapCodDocToType(codDoc);

  const infoFactura = extractTag(innerXml, "infoFactura")
    ?? extractTag(innerXml, "infoNotaCredito")
    ?? extractTag(innerXml, "infoNotaDebito")
    ?? "";

  const issueDate = extractTag(infoFactura, "fechaEmision");
  const tipoIdComprador = extractTag(infoFactura, "tipoIdentificacionComprador");
  const customerIdentification = extractTag(infoFactura, "identificacionComprador");
  const customerName = extractTag(infoFactura, "razonSocialComprador");

  const modifiedDocumentType = extractTag(infoFactura, "codDocModificado");
  const modifiedDocumentNumber = extractTag(infoFactura, "numDocModificado");
  const totalSinImpuestos = Number(extractTag(infoFactura, "totalSinImpuestos") ?? "0");
  const importeTotal = Number(extractTag(infoFactura, "importeTotal") ?? "0");

  const totalImpuestos = extractTag(infoFactura, "totalConImpuestos") ?? "";
  const taxBlocks = extractAllBlocks(totalImpuestos, "totalImpuesto");
  let taxTotal = 0;
  for (const block of taxBlocks) {
    const codigo = extractTag(block, "codigo") ?? "";
    if (codigo === "2" || codigo === "4") {
      taxTotal += Number(extractTag(block, "valor") ?? "0");
    }
  }

  const detalles = extractAllBlocks(innerXml, "detalle");
  const items: ParsedSalesXml["items"] = detalles.map((det) => {
    const productCode = extractTag(det, "codigoPrincipal");
    const productName = extractTag(det, "descripcion");
    const quantity = Number(extractTag(det, "cantidad") ?? "0");
    const unitPrice = Number(extractTag(det, "precioUnitario") ?? "0");
    const discountAmount = Number(extractTag(det, "descuento") ?? "0");
    const lineSubtotal = Number(extractTag(det, "precioTotalSinImpuesto") ?? "0");

    const itemTaxes = extractAllBlocks(det, "impuesto");
    let lineTaxAmount = 0;
    let lineTaxRate = 0;
    for (const imp of itemTaxes) {
      const codigo = extractTag(imp, "codigo") ?? "";
      if (codigo === "2") {
        lineTaxAmount += Number(extractTag(imp, "valor") ?? "0");
        const tarifa = Number(extractTag(imp, "tarifa") ?? "0");
        if (tarifa > lineTaxRate) lineTaxRate = tarifa;
      }
    }

    return {
      productCode,
      productName,
      quantity,
      unitPrice,
      discountAmount,
      subtotal: lineSubtotal,
      taxRate: lineTaxRate,
      taxAmount: lineTaxAmount,
      total: lineSubtotal + lineTaxAmount,
    };
  });

  return {
    accessKey,
    rucEmitter,
    legalName,
    documentNumber,
    documentType,
    issueDate,
    customerIdentificationType: mapIdType(tipoIdComprador),
    customerIdentification,
    customerName,
    subtotal: totalSinImpuestos,
    taxTotal,
    total: importeTotal,
    modifiedDocumentType: modifiedDocumentType ?? null,
    modifiedDocumentNumber: modifiedDocumentNumber ?? null,
    items,
    authorizationStatus,
    authorizationNumber,
    authorizationDate,
  };
}

// ── Single XML Import ────────────────────────────────────────────────────────

export async function importSalesXml(
  tenantId: string,
  xmlContent: string,
  expectedIssuerRuc: string | null,
  options?: SalesXmlImportOptions,
): Promise<SalesXmlImportResult> {
  let parsed: ParsedSalesXml;
  try {
    parsed = parseSalesXml(xmlContent);
  } catch (err) {
    if (err instanceof XmlSanitizeError) {
      return { ok: false, error: err.message };
    }
    return { ok: false, error: "XML inválido o ilegible." };
  }

  if (!parsed.accessKey) {
    return { ok: false, error: "XML no contiene clave de acceso." };
  }

  if (!parsed.documentType) {
    return { ok: false, error: "Tipo de comprobante no reconocido." };
  }

  const strict = options?.strictIssuerValidation ?? true;
  if (strict && expectedIssuerRuc && parsed.rucEmitter) {
    if (parsed.rucEmitter !== expectedIssuerRuc) {
      return {
        ok: false,
        error: `RUC emisor (${parsed.rucEmitter}) no corresponde al tenant (${expectedIssuerRuc}).`,
      };
    }
  }

  const prisma = getPrismaClient();

  // Dedup: ExternalSalesDocument by access key
  const existsByKey = await prisma.externalSalesDocument.findFirst({
    where: { tenantId, accessKey: parsed.accessKey },
    select: { id: true },
  });
  if (existsByKey) {
    return { ok: false, error: "Este comprobante ya está registrado.", externalDocumentId: existsByKey.id };
  }

  // Dedup: ExternalSalesDocument by document number
  const docNumber = parsed.documentNumber ?? "";
  if (docNumber) {
    const existsByNumber = await prisma.externalSalesDocument.findFirst({
      where: { tenantId, documentType: parsed.documentType, documentNumber: docNumber },
      select: { id: true },
    });
    if (existsByNumber) {
      return { ok: false, error: "Este comprobante ya está registrado.", externalDocumentId: existsByNumber.id };
    }
  }

  // Dedup: SriDocument by access key
  const sriDoc = await prisma.sriDocument.findFirst({
    where: { tenantId, accessKey: parsed.accessKey },
    select: { id: true },
  });
  if (sriDoc) {
    return { ok: false, error: "Este comprobante ya existe como documento nativo Facturom." };
  }

  // Dedup: LightweightSale legacy import by external reference
  if (docNumber) {
    const legacySale = await prisma.lightweightSale.findFirst({
      where: { tenantId, origin: "IMPORT", externalReference: docNumber },
      select: { id: true },
    });
    if (legacySale) {
      return { ok: false, error: "Este comprobante ya fue importado como venta interna." };
    }
  }

  const issueDate = parseEcDate(parsed.issueDate) ?? new Date();
  const authDate = parseEcDate(parsed.authorizationDate);
  const importMode = options?.importMode ?? "HISTORICAL";

  const itemsData: Prisma.ExternalSalesDocumentItemCreateWithoutDocumentInput[] = parsed.items.map((item) => ({
    productCode: item.productCode,
    productName: item.productName,
    quantity: new Prisma.Decimal(item.quantity),
    unitPrice: new Prisma.Decimal(item.unitPrice),
    discountAmount: new Prisma.Decimal(item.discountAmount),
    subtotal: new Prisma.Decimal(Number(item.subtotal.toFixed(2))),
    taxRate: new Prisma.Decimal(item.taxRate),
    taxAmount: new Prisma.Decimal(Number(item.taxAmount.toFixed(2))),
    total: new Prisma.Decimal(Number(item.total.toFixed(2))),
  }));

  const rawPayloadBase: Record<string, unknown> = { xml: xmlContent.slice(0, 50000) };
  if (parsed.authorizationStatus) {
    rawPayloadBase.declaredAuthorizationStatus = parsed.authorizationStatus;
    rawPayloadBase.declaredAuthorizationNumber = parsed.authorizationNumber;
    rawPayloadBase.declaredAuthorizationDate = parsed.authorizationDate;
  }
  if (parsed.modifiedDocumentNumber) {
    rawPayloadBase.modifiedDocumentType = parsed.modifiedDocumentType;
    rawPayloadBase.modifiedDocumentNumber = parsed.modifiedDocumentNumber;
  }
  const rawPayload = JSON.parse(JSON.stringify(rawPayloadBase)) as Prisma.InputJsonValue;

  let observation: string | null = null;
  if (parsed.documentType === "CREDIT_NOTE" && parsed.modifiedDocumentNumber) {
    observation = `Modifica factura ${parsed.modifiedDocumentNumber}`;
  } else if (parsed.documentType === "DEBIT_NOTE" && parsed.modifiedDocumentNumber) {
    observation = `Modifica factura ${parsed.modifiedDocumentNumber}`;
  }

  const doc = await prisma.externalSalesDocument.create({
    data: {
      tenantId,
      source: "SRI_FACTURADOR",
      documentType: parsed.documentType,
      documentNumber: docNumber,
      accessKey: parsed.accessKey,
      authorizationDate: authDate,
      issueDate,
      customerIdentificationType: parsed.customerIdentificationType,
      customerIdentification: parsed.customerIdentification,
      customerName: parsed.customerName ?? "Desconocido",
      subtotal: new Prisma.Decimal(Number(parsed.subtotal.toFixed(2))),
      taxTotal: new Prisma.Decimal(Number(parsed.taxTotal.toFixed(2))),
      total: new Prisma.Decimal(Number(parsed.total.toFixed(2))),
      observation,
      status: "IMPORTED",
      importMode,
      rawPayload,
      importBatchId: options?.batchId ?? null,
    },
    select: { id: true },
  });

  if (itemsData.length > 0) {
    await prisma.externalSalesDocumentItem.createMany({
      data: itemsData.map((item) => ({ ...item, documentId: doc.id })),
    });
  }

  return { ok: true, externalDocumentId: doc.id, error: "" };
}

// ── Batch XML Import ─────────────────────────────────────────────────────────

export async function importBatchXml(
  tenantId: string,
  xmlContents: Array<{ fileName: string; content: string }>,
  expectedIssuerRuc: string | null,
  batchId: string,
  importMode?: "HISTORICAL" | "MIGRATION" | "NEW_SALE",
): Promise<BatchXmlResult> {
  let imported = 0;
  let skipped = 0;
  const errors: Array<{ fileName: string; error: string }> = [];
  const results: BatchXmlFileResult[] = [];

  for (const { fileName, content } of xmlContents) {
    const result = await importSalesXml(tenantId, content, expectedIssuerRuc, {
      batchId,
      importMode: importMode ?? "HISTORICAL",
    });

    if (result.ok) {
      imported++;
      results.push({ fileName, ok: true, documentId: result.externalDocumentId });
    } else if (result.externalDocumentId) {
      skipped++;
      results.push({ fileName, ok: false, documentId: result.externalDocumentId, error: result.error });
    } else {
      errors.push({ fileName, error: result.error });
      results.push({ fileName, ok: false, error: result.error });
    }
  }

  return { imported, skipped, errors, results };
}
