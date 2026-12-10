import "@/lib/security/server-only";

export type ParsedAuthorizedSriDocument = {
  documentType: "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE" | "PURCHASE_SETTLEMENT" | "WITHHOLDING" | "REFERRAL_GUIDE" | "UNKNOWN";
  codDoc: string;
  emitter: {
    legalName: string;
    tradeName: string;
    ruc: string;
    dirMatriz: string;
    dirEstablecimiento: string;
    obligadoContabilidad: string;
    contribuyenteRimpe: string;
  };
  authorization: {
    number: string;
    date: string;
    environmentCode: string;
    environmentLabel: string;
    accessKey: string;
  };
  document: {
    typeLabel: string;
    number: string;
    issueDate: string;
  };
  counterpart: {
    label: string;
    name: string;
    identification: string;
  };
  totals: {
    importeTotal: string;
  };
  rawDocumentXml: string;
};

const COD_DOC_MAP: Record<string, { type: ParsedAuthorizedSriDocument["documentType"]; label: string; infoTag: string; counterpartLabel: string }> = {
  "01": { type: "INVOICE", label: "FACTURA", infoTag: "infoFactura", counterpartLabel: "Cliente" },
  "03": { type: "PURCHASE_SETTLEMENT", label: "LIQUIDACIÓN DE COMPRA", infoTag: "infoLiquidacionCompra", counterpartLabel: "Proveedor" },
  "04": { type: "CREDIT_NOTE", label: "NOTA DE CRÉDITO", infoTag: "infoNotaCredito", counterpartLabel: "Cliente" },
  "05": { type: "DEBIT_NOTE", label: "NOTA DE DÉBITO", infoTag: "infoNotaDebito", counterpartLabel: "Cliente" },
  "06": { type: "REFERRAL_GUIDE", label: "GUÍA DE REMISIÓN", infoTag: "infoGuiaRemision", counterpartLabel: "Transportista" },
  "07": { type: "WITHHOLDING", label: "COMPROBANTE DE RETENCIÓN", infoTag: "infoCompRetencion", counterpartLabel: "Proveedor" },
};

function decodeXmlEntities(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function findTag(xml: string, tagName: string) {
  const matcher = new RegExp(
    `<([\\w.-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/([\\w.-]+:)?${tagName}>`,
    "i",
  );
  const match = xml.match(matcher);
  return match ? decodeXmlEntities(match[2] ?? "") : "";
}

const COUNTERPART_NAME_TAGS: Record<string, string> = {
  "01": "razonSocialComprador",
  "03": "razonSocialProveedor",
  "04": "razonSocialComprador",
  "05": "razonSocialComprador",
  "06": "razonSocialTransportista",
  "07": "razonSocialSujetoRetenido",
};

const COUNTERPART_ID_TAGS: Record<string, string> = {
  "01": "identificacionComprador",
  "03": "identificacionProveedor",
  "04": "identificacionComprador",
  "05": "identificacionComprador",
  "06": "identificacionTransportista",
  "07": "identificacionSujetoRetenido",
};

const TOTAL_TAGS: Record<string, string> = {
  "01": "importeTotal",
  "03": "importeTotal",
  "04": "valorModificacion",
  "05": "valorTotal",
  "06": "",
  "07": "",
};

export function parseAuthorizedSriDocumentGeneric(xml: string): ParsedAuthorizedSriDocument {
  const authorizationNumber = findTag(xml, "numeroAutorizacion");
  const authorizationDate = findTag(xml, "fechaAutorizacion");
  const documentXmlRaw = findTag(xml, "comprobante");

  if (!documentXmlRaw) {
    throw new Error("El XML autorizado no contiene el comprobante interno del SRI.");
  }

  const documentXml = decodeXmlEntities(documentXmlRaw);

  const infoTributaria = findTag(documentXml, "infoTributaria");
  if (!infoTributaria) {
    throw new Error("El XML autorizado no contiene información tributaria.");
  }

  const codDoc = findTag(infoTributaria, "codDoc");
  const ambienteCode = findTag(infoTributaria, "ambiente");

  const mapping = COD_DOC_MAP[codDoc] ?? { type: "UNKNOWN" as const, label: `DESCONOCIDO (${codDoc})`, infoTag: "", counterpartLabel: "Contraparte" };

  const infoSection = mapping.infoTag ? findTag(documentXml, mapping.infoTag) : "";

  const counterpartNameTag = COUNTERPART_NAME_TAGS[codDoc] ?? "";
  const counterpartIdTag = COUNTERPART_ID_TAGS[codDoc] ?? "";
  const totalTag = TOTAL_TAGS[codDoc] ?? "";

  return {
    documentType: mapping.type,
    codDoc,
    emitter: {
      legalName: findTag(infoTributaria, "razonSocial") || "N/A",
      tradeName: findTag(infoTributaria, "nombreComercial"),
      ruc: findTag(infoTributaria, "ruc") || "N/A",
      dirMatriz: findTag(infoTributaria, "dirMatriz"),
      dirEstablecimiento: infoSection ? findTag(infoSection, "dirEstablecimiento") : "",
      obligadoContabilidad: infoSection ? findTag(infoSection, "obligadoContabilidad") : "",
      contribuyenteRimpe: findTag(infoTributaria, "contribuyenteRimpe"),
    },
    authorization: {
      number: authorizationNumber || "N/A",
      date: authorizationDate || "N/A",
      environmentCode: ambienteCode,
      environmentLabel: ambienteCode === "2" ? "PRODUCCIÓN" : "PRUEBAS",
      accessKey: findTag(infoTributaria, "claveAcceso") || authorizationNumber || "N/A",
    },
    document: {
      typeLabel: mapping.label,
      number: [
        findTag(infoTributaria, "estab"),
        findTag(infoTributaria, "ptoEmi"),
        findTag(infoTributaria, "secuencial"),
      ].filter(Boolean).join("-"),
      issueDate: infoSection ? findTag(infoSection, "fechaEmision") : "N/A",
    },
    counterpart: {
      label: mapping.counterpartLabel,
      name: counterpartNameTag && infoSection ? findTag(infoSection, counterpartNameTag) : "N/A",
      identification: counterpartIdTag && infoSection ? findTag(infoSection, counterpartIdTag) : "N/A",
    },
    totals: {
      importeTotal: totalTag && infoSection ? (findTag(infoSection, totalTag) || "0.00") : "0.00",
    },
    rawDocumentXml: documentXml,
  };
}
