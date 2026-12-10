import "@/lib/security/server-only";
import { buildSriAccessKey, createStableNumericCode } from "./sri-access-key";
import { formatEcuadorSriDate } from "./sri-ecuador-date";
import {
  xmlEscape,
  FACTUROM_ELECTRONIC_BILLING_PROVIDER_RUC,
  FACTUROM_SYSTEM_NAME,
  buildSriDocumentDisplayNumber,
} from "./sri-xml";

export type RemissionGuideRecipient = {
  identification: string;
  name: string;
  address: string;
  transferReason: string;
  customsDocNumber?: string | null;
  destinationEstablishmentCode?: string | null;
  route?: string | null;
  supportDocumentType?: string | null;
  supportDocumentNumber?: string | null;
  supportDocumentAuthNumber?: string | null;
  supportDocumentDate?: Date | null;
  items: Array<{
    code: string;
    additionalCode?: string | null;
    description: string;
    quantity: number;
  }>;
};

export type RemissionGuideXmlParams = {
  documentId: string;
  persistedAccessKey?: string | null;
  profile: {
    legalName: string;
    tradeName: string | null;
    ruc: string;
    environment: "TEST" | "PRODUCTION";
    accountingRequired: boolean;
    taxRegimeCode?: string | null;
    contribuyenteRimpe?: string | null;
    dirMatriz?: string | null;
    specialTaxpayerNumber?: string | null;
    companyEmail?: string | null;
  };
  establishment: { code: string; name: string; address: string };
  issuePoint: { code: string };
  sequentialNumber: number;
  departureAddress: string;
  transporter: {
    name: string;
    identification: string;
    identificationType?: "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null;
    licensePlate: string;
  };
  transportStartDate: Date;
  transportEndDate: Date;
  issuedAt: Date;
  recipients: RemissionGuideRecipient[];
};

function pad(n: number, digits: number): string {
  return String(n).padStart(digits, "0");
}

function dec(value: number, digits = 2): string {
  return value.toFixed(digits);
}

function resolveIdentificacion(
  identification: string,
  identificationType?: "RUC" | "CEDULA" | "PASSPORT" | "FOREIGN_ID" | null,
): { tipo: string; valor: string } {
  if (/^\d{13}$/.test(identification)) return { tipo: "04", valor: identification };
  if (/^\d{10}$/.test(identification)) return { tipo: "05", valor: identification };
  if (identificationType === "RUC") return { tipo: "04", valor: identification };
  if (identificationType === "CEDULA") return { tipo: "05", valor: identification };
  return { tipo: "06", valor: identification };
}

export function buildUnsignedSriRemissionGuideXml(params: RemissionGuideXmlParams) {
  const displayNumber = buildSriDocumentDisplayNumber(
    params.establishment.code,
    params.issuePoint.code,
    params.sequentialNumber,
  );

  const warnings: string[] = [];
  const missingFields: string[] = [];

  if (!params.profile.ruc || !/^\d{13}$/.test(params.profile.ruc)) {
    missingFields.push("RUC del emisor debe tener 13 dígitos.");
  }
  if (params.recipients.length === 0) {
    missingFields.push("La guía de remisión debe tener al menos un destinatario.");
  }
  if (!params.departureAddress.trim()) {
    missingFields.push("La dirección de partida es requerida.");
  }
  if (!params.transporter.name.trim()) {
    missingFields.push("El nombre del transportista es requerido.");
  }
  if (!params.transporter.licensePlate.trim()) {
    missingFields.push("La placa del vehículo es requerida.");
  }

  const ambiente = params.profile.environment === "PRODUCTION" ? "2" : "1";
  const fechaEmision = formatEcuadorSriDate(params.issuedAt);
  const fechaIniTransporte = formatEcuadorSriDate(params.transportStartDate);
  const fechaFinTransporte = formatEcuadorSriDate(params.transportEndDate);

  const { tipo: tipoIdTransportista, valor: idTransportista } = resolveIdentificacion(
    params.transporter.identification,
    params.transporter.identificationType,
  );

  let accessKey: string | null = null;
  let claveAcceso = "PENDIENTE_DE_GENERAR";

  if (params.persistedAccessKey) {
    accessKey = params.persistedAccessKey;
    claveAcceso = params.persistedAccessKey;
  } else if (missingFields.length === 0) {
    try {
      const numericCode = createStableNumericCode(params.documentId);
      const keyResult = buildSriAccessKey({
        issuedAt: params.issuedAt,
        documentType: "REFERRAL_GUIDE",
        ruc: params.profile.ruc,
        environment: params.profile.environment,
        establishmentCode: params.establishment.code,
        issuePointCode: params.issuePoint.code,
        sequentialNumber: params.sequentialNumber,
        numericCode,
      });
      accessKey = keyResult.accessKey;
      claveAcceso = keyResult.accessKey;
    } catch {
      warnings.push("No se pudo generar la clave de acceso.");
    }
  }

  const dirMatriz = xmlEscape(params.profile.dirMatriz ?? params.establishment.address);
  const contribuyenteRimpeXml = params.profile.contribuyenteRimpe
    && ["RIMPE_EMPRENDEDOR", "RIMPE_NEGOCIO_POPULAR"].includes(params.profile.taxRegimeCode ?? "")
    ? `\n    <contribuyenteRimpe>${xmlEscape(params.profile.contribuyenteRimpe)}</contribuyenteRimpe>`
    : "";

  const specialTaxpayerXml = params.profile.specialTaxpayerNumber
    ? `\n    <contribuyenteEspecial>${xmlEscape(params.profile.specialTaxpayerNumber)}</contribuyenteEspecial>`
    : "";

  const recipientsXml = params.recipients.map((r) => {
    const itemsXml = r.items.map((item) => {
      const auxCode = item.additionalCode?.trim()
        ? `\n          <codigoAdicional>${xmlEscape(item.additionalCode.trim())}</codigoAdicional>`
        : "";
      return `        <detalle>
          <codigoInterno>${xmlEscape(item.code)}</codigoInterno>${auxCode}
          <descripcion>${xmlEscape(item.description)}</descripcion>
          <cantidad>${dec(item.quantity, 4)}</cantidad>
        </detalle>`;
    }).join("\n");

    const supportDocXml = r.supportDocumentNumber
      ? `\n      <codDocSustento>${xmlEscape(r.supportDocumentType || "01")}</codDocSustento>
      <numDocSustento>${xmlEscape(r.supportDocumentNumber)}</numDocSustento>${r.supportDocumentAuthNumber ? `\n      <numAutDocSustento>${xmlEscape(r.supportDocumentAuthNumber)}</numAutDocSustento>` : ""}${r.supportDocumentDate ? `\n      <fechaEmisionDocSustento>${formatEcuadorSriDate(r.supportDocumentDate)}</fechaEmisionDocSustento>` : ""}`
      : "";

    const customsXml = r.customsDocNumber?.trim()
      ? `\n      <docAduaneroUnico>${xmlEscape(r.customsDocNumber)}</docAduaneroUnico>`
      : "";

    const destEstabXml = r.destinationEstablishmentCode?.trim()
      ? `\n      <codEstabDestino>${xmlEscape(r.destinationEstablishmentCode)}</codEstabDestino>`
      : "";

    const routeXml = r.route?.trim()
      ? `\n      <ruta>${xmlEscape(r.route)}</ruta>`
      : "";

    return `    <destinatario>
      <identificacionDestinatario>${xmlEscape(r.identification)}</identificacionDestinatario>
      <razonSocialDestinatario>${xmlEscape(r.name)}</razonSocialDestinatario>
      <dirDestinatario>${xmlEscape(r.address)}</dirDestinatario>
      <motivoTraslado>${xmlEscape(r.transferReason)}</motivoTraslado>${customsXml}${destEstabXml}${routeXml}${supportDocXml}
      <detalles>
${itemsXml}
      </detalles>
    </destinatario>`;
  }).join("\n");

  const infoAdicionalItems: string[] = [];
  if (params.profile.companyEmail) {
    infoAdicionalItems.push(
      `    <campoAdicional nombre="EMAIL EMPRESA">${xmlEscape(params.profile.companyEmail)}</campoAdicional>`,
    );
  }
  infoAdicionalItems.push(
    `    <campoAdicional nombre="RUC PROVEEDOR FACTURACIÓN ELECTRONICA">${FACTUROM_ELECTRONIC_BILLING_PROVIDER_RUC}</campoAdicional>`,
  );
  infoAdicionalItems.push(
    `    <campoAdicional nombre="SISTEMA">${FACTUROM_SYSTEM_NAME}</campoAdicional>`,
  );

  const infoAdicionalXml = infoAdicionalItems.length > 0
    ? `\n  <infoAdicional>\n${infoAdicionalItems.join("\n")}\n  </infoAdicional>`
    : "";

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!-- XML PRELIMINAR — NO FIRMADO — SIN VALIDEZ TRIBUTARIA -->
<guiaRemision id="comprobante" version="1.1.0">
  <infoTributaria>
    <ambiente>${ambiente}</ambiente>
    <tipoEmision>1</tipoEmision>
    <razonSocial>${xmlEscape(params.profile.legalName)}</razonSocial>
    <nombreComercial>${xmlEscape(params.profile.tradeName ?? params.profile.legalName)}</nombreComercial>
    <ruc>${xmlEscape(params.profile.ruc)}</ruc>
    <claveAcceso>${claveAcceso}</claveAcceso>
    <codDoc>06</codDoc>
    <estab>${xmlEscape(params.establishment.code)}</estab>
    <ptoEmi>${xmlEscape(params.issuePoint.code)}</ptoEmi>
    <secuencial>${pad(params.sequentialNumber, 9)}</secuencial>
    <dirMatriz>${dirMatriz}</dirMatriz>${contribuyenteRimpeXml}
  </infoTributaria>
  <infoGuiaRemision>
    <dirEstablecimiento>${xmlEscape(params.establishment.address)}</dirEstablecimiento>
    <dirPartida>${xmlEscape(params.departureAddress)}</dirPartida>
    <razonSocialTransportista>${xmlEscape(params.transporter.name)}</razonSocialTransportista>
    <tipoIdentificacionTransportista>${tipoIdTransportista}</tipoIdentificacionTransportista>
    <rucTransportista>${xmlEscape(idTransportista)}</rucTransportista>
    <obligadoContabilidad>${params.profile.accountingRequired ? "SI" : "NO"}</obligadoContabilidad>${specialTaxpayerXml}
    <fechaIniTransporte>${fechaIniTransporte}</fechaIniTransporte>
    <fechaFinTransporte>${fechaFinTransporte}</fechaFinTransporte>
    <placa>${xmlEscape(params.transporter.licensePlate)}</placa>
  </infoGuiaRemision>
  <destinatarios>
${recipientsXml}
  </destinatarios>${infoAdicionalXml}
</guiaRemision>`;

  return { xml, displayNumber, warnings, missingFields, accessKey, numberingPersisted: Boolean(params.persistedAccessKey) };
}
