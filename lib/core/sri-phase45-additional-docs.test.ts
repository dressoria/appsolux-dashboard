import { describe, it, before } from "node:test";
import assert from "node:assert/strict";

// ═══════════════════════════════════════════════════════════════════════════════
// Phase 4.5 — Additional electronic document types
// Covers: Withholding (07), Settlement (03), Debit Note (05), Remission Guide (06)
// ═══════════════════════════════════════════════════════════════════════════════

// ── A. Withholding XML Builder v1.0.0 ─────────────────────────────────────────

let buildWithholdingXml: typeof import("./purchase-withholding-xml").buildWithholdingXml;

before(async () => {
  const mod = await import("./purchase-withholding-xml");
  buildWithholdingXml = mod.buildWithholdingXml;
});

const baseWithholdingProfile = {
  legalName: "EMPRESA TEST S.A.",
  tradeName: "EMPRESA TEST",
  ruc: "1793242481001",
  environment: "TEST" as const,
  accountingRequired: true,
  dirMatriz: "Quito, Ecuador",
  companyEmail: "test@empresa.com",
  taxRegimeCode: null as string | null,
  contribuyenteRimpe: null as string | null,
  specialTaxpayerNumber: null as string | null,
};

describe("A. Withholding XML v1.0.0", () => {
  it("A1. generates valid XML with codDoc 07", () => {
    const xml = buildWithholdingXml({
      documentId: "wh-001",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROVEEDOR TEST", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      lines: [{
        taxType: "RENTA",
        code: "303",
        taxBase: 100,
        percentage: 1,
        retainedAmount: 1,
        purchaseDocumentNumber: "001-001-000000001",
        purchaseDocumentDate: new Date("2026-12-01"),
      }],
    });
    assert.ok(xml.includes("<codDoc>07</codDoc>"));
    assert.ok(xml.includes('version="1.0.0"'));
    assert.ok(xml.includes("<comprobanteRetencion"));
    assert.ok(xml.includes("<periodoFiscal>12/2026</periodoFiscal>"));
    assert.ok(xml.includes("<codigoRetencion>303</codigoRetencion>"));
    assert.ok(xml.includes("<porcentajeRetener>1.00</porcentajeRetener>"));
    assert.ok(xml.includes("<valorRetenido>1.00</valorRetenido>"));
  });

  it("A2. supports IVA and RENTA retention types", () => {
    const xml = buildWithholdingXml({
      documentId: "wh-002",
      accessKey: "2".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 2,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROVEEDOR", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      lines: [
        { taxType: "RENTA", code: "303", taxBase: 100, percentage: 1, retainedAmount: 1 },
        { taxType: "IVA", code: "725", taxBase: 15, percentage: 100, retainedAmount: 15 },
      ],
    });
    assert.ok(xml.includes("<codigo>1</codigo>"));
    assert.ok(xml.includes("<codigo>2</codigo>"));
  });

  it("A3. renders RIMPE regime when applicable", () => {
    const xml = buildWithholdingXml({
      documentId: "wh-003",
      accessKey: "3".repeat(49),
      profile: { ...baseWithholdingProfile, contribuyenteRimpe: "CONTRIBUYENTE RÉGIMEN RIMPE", taxRegimeCode: "RIMPE_EMPRENDEDOR" },
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 3,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROV", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      lines: [{ taxType: "RENTA", code: "303", taxBase: 100, percentage: 1, retainedAmount: 1 }],
    });
    assert.ok(xml.includes("<contribuyenteRimpe>"));
  });
});

// ── B. Withholding XML Builder v2.0.0 ─────────────────────────────────────────

let buildWithholdingV2Xml: typeof import("./purchase-withholding-v2-xml").buildWithholdingV2Xml;

describe("B. Withholding XML v2.0.0", () => {
  before(async () => {
    const mod = await import("./purchase-withholding-v2-xml");
    buildWithholdingV2Xml = mod.buildWithholdingV2Xml;
  });

  it("B1. generates valid v2 XML with docsSustento structure", () => {
    const xml = buildWithholdingV2Xml({
      documentId: "whv2-001",
      accessKey: "4".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROV", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      supportDocuments: [{
        codSustento: "01",
        codDocSustento: "01",
        numDocSustento: "001-001-000000001",
        fechaEmisionDocSustento: new Date("2026-12-01"),
        fechaRegistroContable: new Date("2026-12-05"),
        numAutDocSustento: "5".repeat(49),
        pagoLocExt: "01",
        totalSinImpuestos: 100,
        importeTotal: 115,
        taxes: [{ codImpuestoDocSustento: "2", codigoPorcentaje: "4", baseImponible: 100, tarifa: 15, valorImpuesto: 15 }],
        retentions: [{ codigo: "1", codigoRetencion: "303", baseImponible: 100, porcentajeRetener: 1, valorRetenido: 1 }],
        payments: [{ formaPago: "20", total: 114 }],
      }],
    });
    assert.ok(xml.includes('version="2.0.0"'));
    assert.ok(xml.includes("<codDoc>07</codDoc>"));
    assert.ok(xml.includes("<docsSustento>"));
    assert.ok(xml.includes("<codSustento>01</codSustento>"));
    assert.ok(xml.includes("<retenciones>"));
  });

  it("B2. supports multiple supporting documents", () => {
    const xml = buildWithholdingV2Xml({
      documentId: "whv2-002",
      accessKey: "6".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 2,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROV", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      supportDocuments: [
        {
          codSustento: "01", codDocSustento: "01", numDocSustento: "001-001-000000001",
          fechaEmisionDocSustento: new Date("2026-11-01"), fechaRegistroContable: new Date("2026-11-05"),
          numAutDocSustento: "7".repeat(49), pagoLocExt: "01", totalSinImpuestos: 50, importeTotal: 57.5,
          taxes: [{ codImpuestoDocSustento: "2", codigoPorcentaje: "4", baseImponible: 50, tarifa: 15, valorImpuesto: 7.5 }],
          retentions: [{ codigo: "1", codigoRetencion: "303", baseImponible: 50, porcentajeRetener: 1, valorRetenido: 0.5 }],
          payments: [],
        },
        {
          codSustento: "01", codDocSustento: "01", numDocSustento: "001-001-000000002",
          fechaEmisionDocSustento: new Date("2026-12-01"), fechaRegistroContable: new Date("2026-12-05"),
          numAutDocSustento: "8".repeat(49), pagoLocExt: "01", totalSinImpuestos: 200, importeTotal: 230,
          taxes: [{ codImpuestoDocSustento: "2", codigoPorcentaje: "4", baseImponible: 200, tarifa: 15, valorImpuesto: 30 }],
          retentions: [{ codigo: "1", codigoRetencion: "303", baseImponible: 200, porcentajeRetener: 1, valorRetenido: 2 }],
          payments: [{ formaPago: "20", total: 228 }],
        },
      ],
    });
    const matches = xml.match(/<docSustento>/g);
    assert.equal(matches?.length, 2);
  });
});

// ── C. Settlement XML Builder v1.1.0 ──────────────────────────────────────────

let buildSettlementXml: typeof import("./purchase-settlement-xml").buildSettlementXml;

describe("C. Settlement XML v1.1.0 (codDoc 03)", () => {
  before(async () => {
    const mod = await import("./purchase-settlement-xml");
    buildSettlementXml = mod.buildSettlementXml;
  });

  it("C1. generates valid settlement XML", () => {
    const xml = buildSettlementXml({
      documentId: "set-001",
      accessKey: "9".repeat(49),
      profile: { ...baseWithholdingProfile, companyPhone: "0999999999" },
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PERSONA NATURAL", identification: "1712345678", address: "Guayaquil" },
      lines: [{ description: "Producto agrícola", quantity: 10, unitPrice: 5, discountAmount: 0, subtotal: 50, taxRate: 15, taxAmount: 7.5 }],
      subtotal: 50,
      discountTotal: 0,
      taxTotal: 7.5,
      grandTotal: 57.5,
      sriPaymentCode: "01",
    });
    assert.ok(xml.includes("<codDoc>03</codDoc>"));
    assert.ok(xml.includes("<liquidacionCompra"));
    assert.ok(xml.includes('version="1.1.0"'));
    assert.ok(xml.includes("<infoLiquidacionCompra>"));
    assert.ok(xml.includes("<razonSocialProveedor>PERSONA NATURAL</razonSocialProveedor>"));
    assert.ok(xml.includes("<direccionProveedor>Guayaquil</direccionProveedor>"));
  });

  it("C2. handles IVA rate mapping correctly", () => {
    const xml = buildSettlementXml({
      documentId: "set-002",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 2,
      issuedAt: new Date("2026-12-07"),
      supplier: { name: "PROV", identification: "1712345678" },
      lines: [
        { description: "Item 0%", quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10, taxRate: 0, taxAmount: 0 },
        { description: "Item 15%", quantity: 1, unitPrice: 20, discountAmount: 0, subtotal: 20, taxRate: 15, taxAmount: 3 },
      ],
      subtotal: 30, discountTotal: 0, taxTotal: 3, grandTotal: 33,
      sriPaymentCode: "20",
    });
    assert.ok(xml.includes("<codigoPorcentaje>0</codigoPorcentaje>"));
    assert.ok(xml.includes("<codigoPorcentaje>4</codigoPorcentaje>"));
  });

  it("C3. rejects unsupported IVA rates", () => {
    assert.throws(
      () => buildSettlementXml({
        documentId: "set-err",
        accessKey: "1".repeat(49),
        profile: baseWithholdingProfile,
        establishment: { code: "001", address: "Quito" },
        issuePoint: { code: "001" },
        sequentialNumber: 3,
        issuedAt: new Date("2026-12-07"),
        supplier: { name: "PROV", identification: "1712345678" },
        lines: [{ description: "X", quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10, taxRate: 99, taxAmount: 9.9 }],
        subtotal: 10, discountTotal: 0, taxTotal: 9.9, grandTotal: 19.9,
        sriPaymentCode: "01",
      }),
      { message: /Tarifa IVA no soportada: 99%/ },
    );
  });
});

// ── D. Debit Note XML Builder v1.0.0 ──────────────────────────────────────────

let buildUnsignedSriDebitNoteXml: typeof import("./sri-debit-note-xml").buildUnsignedSriDebitNoteXml;

describe("D. Debit Note XML v1.0.0 (codDoc 05)", () => {
  before(async () => {
    const mod = await import("./sri-debit-note-xml");
    buildUnsignedSriDebitNoteXml = mod.buildUnsignedSriDebitNoteXml;
  });

  it("D1. generates valid debit note XML with access key", () => {
    const result = buildUnsignedSriDebitNoteXml({
      documentId: "dn-001",
      profile: {
        legalName: "EMPRESA TEST S.A.",
        tradeName: "EMPRESA TEST",
        ruc: "1793242481001",
        environment: "TEST",
        accountingRequired: true,
        dirMatriz: "Quito",
        companyEmail: "test@test.com",
      },
      establishment: { code: "001", name: "Principal", address: "Quito" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      sourceInvoice: {
        displayNumber: "001-001-000000100",
        issuedAt: new Date("2026-11-15"),
      },
      document: {
        customerName: "CLIENTE TEST",
        customerIdentification: "1712345678001",
        subtotal: "50",
        taxTotal: "7.50",
        grandTotal: "57.50",
        issuedAt: new Date("2026-12-07"),
        createdAt: new Date("2026-12-07"),
      },
      reasons: [
        { description: "Interés por mora", amount: "50", taxRate: "15", taxAmount: "7.50" },
      ],
    });
    assert.ok(result.xml.includes("<codDoc>05</codDoc>"));
    assert.ok(result.xml.includes("<notaDebito"));
    assert.ok(result.xml.includes('version="1.0.0"'));
    assert.ok(result.xml.includes("<codDocModificado>01</codDocModificado>"));
    assert.ok(result.xml.includes("<numDocModificado>001-001-000000100</numDocModificado>"));
    assert.ok(result.xml.includes("<razon>Interés por mora</razon>"));
    assert.ok(result.accessKey !== null);
    assert.equal(result.accessKey!.length, 49);
    assert.equal(result.missingFields.length, 0);
  });

  it("D2. generates access key with correct codDoc 05 prefix", () => {
    const result = buildUnsignedSriDebitNoteXml({
      documentId: "dn-002",
      profile: {
        legalName: "EMPRESA",
        tradeName: null,
        ruc: "1793242481001",
        environment: "TEST",
        accountingRequired: false,
      },
      establishment: { code: "002", name: "Sucursal", address: "Guayaquil" },
      issuePoint: { code: "003" },
      sequentialNumber: 42,
      sourceInvoice: { displayNumber: "002-003-000000050", issuedAt: new Date("2026-10-01") },
      document: {
        customerName: "CLIENTE",
        customerIdentification: "0912345678",
        subtotal: "100",
        taxTotal: "15",
        grandTotal: "115",
        issuedAt: new Date("2026-12-07"),
        createdAt: new Date("2026-12-07"),
      },
      reasons: [{ description: "Ajuste", amount: "100", taxRate: "15", taxAmount: "15" }],
    });
    assert.ok(result.accessKey!.includes("05"));
    assert.equal(result.displayNumber, "002-003-000000042");
  });

  it("D3. reports missing fields when RUC is invalid", () => {
    const result = buildUnsignedSriDebitNoteXml({
      documentId: "dn-err",
      profile: {
        legalName: "X",
        tradeName: null,
        ruc: "INVALID",
        environment: "TEST",
        accountingRequired: false,
      },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      sourceInvoice: { displayNumber: "001-001-000000001", issuedAt: new Date() },
      document: {
        customerName: "C",
        customerIdentification: null,
        subtotal: "10",
        taxTotal: "1.5",
        grandTotal: "11.5",
        issuedAt: null,
        createdAt: new Date(),
      },
      reasons: [{ description: "R", amount: "10", taxRate: "15", taxAmount: "1.5" }],
    });
    assert.ok(result.missingFields.length > 0);
    assert.ok(result.missingFields.some((f: string) => f.includes("RUC")));
  });
});

// ── E. Remission Guide XML Builder v1.1.0 ─────────────────────────────────────

let buildUnsignedSriRemissionGuideXml: typeof import("./sri-remission-guide-xml").buildUnsignedSriRemissionGuideXml;

describe("E. Remission Guide XML v1.1.0 (codDoc 06)", () => {
  before(async () => {
    const mod = await import("./sri-remission-guide-xml");
    buildUnsignedSriRemissionGuideXml = mod.buildUnsignedSriRemissionGuideXml;
  });

  it("E1. generates valid remission guide XML", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "rg-001",
      profile: {
        legalName: "EMPRESA TEST S.A.",
        tradeName: "EMPRESA TEST",
        ruc: "1793242481001",
        environment: "TEST",
        accountingRequired: true,
        dirMatriz: "Quito",
        companyEmail: "test@test.com",
      },
      establishment: { code: "001", name: "Principal", address: "Quito, Pichincha" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "Bodega Central, Quito",
      transporter: {
        name: "TRANSPORTES ABC",
        identification: "1793000000001",
        licensePlate: "PBC-1234",
      },
      transportStartDate: new Date("2026-12-08"),
      transportEndDate: new Date("2026-12-09"),
      issuedAt: new Date("2026-12-07"),
      recipients: [{
        identification: "0912345678001",
        name: "DESTINATARIO TEST",
        address: "Guayaquil, Guayas",
        transferReason: "Venta de mercadería",
        items: [
          { code: "PROD-001", description: "Producto A", quantity: 10 },
          { code: "PROD-002", description: "Producto B", quantity: 5 },
        ],
      }],
    });
    assert.ok(result.xml.includes("<codDoc>06</codDoc>"));
    assert.ok(result.xml.includes("<guiaRemision"));
    assert.ok(result.xml.includes('version="1.1.0"'));
    assert.ok(result.xml.includes("<infoGuiaRemision>"));
    assert.ok(result.xml.includes("<dirPartida>Bodega Central, Quito</dirPartida>"));
    assert.ok(result.xml.includes("<razonSocialTransportista>TRANSPORTES ABC</razonSocialTransportista>"));
    assert.ok(result.xml.includes("<placa>PBC-1234</placa>"));
    assert.ok(result.xml.includes("<destinatarios>"));
    assert.ok(result.xml.includes("<motivoTraslado>Venta de mercadería</motivoTraslado>"));
    assert.ok(result.xml.includes("<codigoInterno>PROD-001</codigoInterno>"));
    assert.ok(result.accessKey !== null);
    assert.equal(result.accessKey!.length, 49);
    assert.equal(result.missingFields.length, 0);
  });

  it("E2. generates access key with codDoc 06", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "rg-002",
      profile: {
        legalName: "EMPRESA",
        tradeName: null,
        ruc: "1793242481001",
        environment: "PRODUCTION",
        accountingRequired: false,
      },
      establishment: { code: "003", name: "Bodega", address: "Cuenca" },
      issuePoint: { code: "002" },
      sequentialNumber: 99,
      departureAddress: "Cuenca",
      transporter: { name: "T", identification: "1712345678001", licensePlate: "ABC-123" },
      transportStartDate: new Date("2026-12-10"),
      transportEndDate: new Date("2026-12-11"),
      issuedAt: new Date("2026-12-07"),
      recipients: [{
        identification: "0912345678",
        name: "D",
        address: "G",
        transferReason: "Transferencia",
        items: [{ code: "X", description: "Item", quantity: 1 }],
      }],
    });
    assert.ok(result.accessKey!.includes("06"));
    assert.equal(result.displayNumber, "003-002-000000099");
  });

  it("E3. supports multiple recipients", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "rg-003",
      profile: {
        legalName: "EMP",
        tradeName: null,
        ruc: "1793242481001",
        environment: "TEST",
        accountingRequired: false,
      },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "Quito",
      transporter: { name: "T", identification: "1712345678001", licensePlate: "XYZ-999" },
      transportStartDate: new Date("2026-12-08"),
      transportEndDate: new Date("2026-12-09"),
      issuedAt: new Date("2026-12-07"),
      recipients: [
        { identification: "0912345678001", name: "Dest A", address: "Guayaquil", transferReason: "Venta", items: [{ code: "A", description: "Item A", quantity: 5 }] },
        { identification: "0712345678001", name: "Dest B", address: "Cuenca", transferReason: "Transferencia", items: [{ code: "B", description: "Item B", quantity: 3 }] },
      ],
    });
    const destMatches = result.xml.match(/<destinatario>/g);
    assert.equal(destMatches?.length, 2);
  });

  it("E4. includes supporting document reference when provided", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "rg-004",
      profile: {
        legalName: "EMP",
        tradeName: null,
        ruc: "1793242481001",
        environment: "TEST",
        accountingRequired: false,
      },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "Quito",
      transporter: { name: "T", identification: "1712345678001", licensePlate: "ABC-123" },
      transportStartDate: new Date("2026-12-08"),
      transportEndDate: new Date("2026-12-09"),
      issuedAt: new Date("2026-12-07"),
      recipients: [{
        identification: "0912345678001",
        name: "Dest",
        address: "GYE",
        transferReason: "Venta",
        supportDocumentType: "01",
        supportDocumentNumber: "001-001-000000050",
        supportDocumentAuthNumber: "A".repeat(49),
        supportDocumentDate: new Date("2026-12-05"),
        items: [{ code: "P1", description: "Prod", quantity: 10 }],
      }],
    });
    assert.ok(result.xml.includes("<codDocSustento>01</codDocSustento>"));
    assert.ok(result.xml.includes("<numDocSustento>001-001-000000050</numDocSustento>"));
    assert.ok(result.xml.includes("<numAutDocSustento>"));
  });

  it("E5. reports missing fields when required data is absent", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "rg-err",
      profile: {
        legalName: "EMP",
        tradeName: null,
        ruc: "INVALID",
        environment: "TEST",
        accountingRequired: false,
      },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "",
      transporter: { name: "", identification: "123", licensePlate: "" },
      transportStartDate: new Date(),
      transportEndDate: new Date(),
      issuedAt: new Date(),
      recipients: [],
    });
    assert.ok(result.missingFields.length >= 3);
    assert.ok(result.missingFields.some((f: string) => f.includes("RUC")));
    assert.ok(result.missingFields.some((f: string) => f.includes("destinatario")));
    assert.ok(result.missingFields.some((f: string) => f.includes("dirección de partida") || f.includes("placa") || f.includes("transportista")));
  });
});

// ── F. Access Key Generation ──────────────────────────────────────────────────

let getSriDocumentCode: typeof import("./sri-access-key").getSriDocumentCode;
let buildSriAccessKey: typeof import("./sri-access-key").buildSriAccessKey;
let createStableNumericCode: typeof import("./sri-access-key").createStableNumericCode;

describe("F. Access key generation for all document types", () => {
  before(async () => {
    const mod = await import("./sri-access-key");
    getSriDocumentCode = mod.getSriDocumentCode;
    buildSriAccessKey = mod.buildSriAccessKey;
    createStableNumericCode = mod.createStableNumericCode;
  });

  it("F1. maps all 6 document types to correct SRI codes", () => {
    assert.equal(getSriDocumentCode("INVOICE"), "01");
    assert.equal(getSriDocumentCode("PURCHASE_SETTLEMENT"), "03");
    assert.equal(getSriDocumentCode("CREDIT_NOTE"), "04");
    assert.equal(getSriDocumentCode("DEBIT_NOTE"), "05");
    assert.equal(getSriDocumentCode("REFERRAL_GUIDE"), "06");
    assert.equal(getSriDocumentCode("WITHHOLDING"), "07");
  });

  it("F2. rejects unsupported document types", () => {
    assert.throws(() => getSriDocumentCode("UNKNOWN"), { message: /no soportado/ });
  });

  it("F3. generates valid 49-digit access keys for each type", () => {
    const types = ["PURCHASE_SETTLEMENT", "DEBIT_NOTE", "REFERRAL_GUIDE", "WITHHOLDING"] as const;
    for (const docType of types) {
      const numericCode = createStableNumericCode(`test-${docType}`);
      const result = buildSriAccessKey({
        issuedAt: new Date("2026-12-07"),
        documentType: docType,
        ruc: "1793242481001",
        environment: "TEST",
        establishmentCode: "001",
        issuePointCode: "001",
        sequentialNumber: 1,
        numericCode,
      });
      assert.equal(result.accessKey.length, 49, `${docType} should generate 49-digit key`);
      assert.ok(/^\d{49}$/.test(result.accessKey), `${docType} key should be numeric only`);
    }
  });
});

// ── G. Technical Checklist ────────────────────────────────────────────────────

let runSriTechnicalChecklist: typeof import("./sri-technical-checklist").runSriTechnicalChecklist;

describe("G. Technical checklist for new document types", () => {
  before(async () => {
    const mod = await import("./sri-technical-checklist");
    runSriTechnicalChecklist = mod.runSriTechnicalChecklist;
  });

  const baseChecklistDoc = {
    status: "DRAFT",
    sequenceId: null as string | null,
    grandTotal: "100",
    sequentialNumber: null as number | null,
    accessKey: null as string | null,
    customerName: "TEST COUNTERPART",
    customerIdentification: "1712345678001",
    customerEmail: "test@test.com",
    issuedAt: new Date("2026-12-07"),
    createdAt: new Date("2026-12-07"),
  };

  const baseProfile = { ruc: "1793242481001", legalName: "EMPRESA", environment: "TEST" as const };
  const baseEstab = { code: "001", name: "Principal" };
  const baseIssuePoint = { code: "001" };
  const baseSequence = { isActive: true, currentNumber: 1 };

  it("G1. DEBIT_NOTE passes checklist with valid data", () => {
    const result = runSriTechnicalChecklist({
      documentId: "dn-chk",
      document: { ...baseChecklistDoc, documentType: "DEBIT_NOTE" },
      lines: [{ itemName: "Interés", quantity: "1", unitPrice: "100" }],
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.equal(result.status, "READY");
    assert.ok(result.passedChecks.some((c: string) => c.includes("Nota de débito")));
  });

  it("G2. WITHHOLDING passes checklist with withholding lines", () => {
    const result = runSriTechnicalChecklist({
      documentId: "wh-chk",
      document: { ...baseChecklistDoc, documentType: "WITHHOLDING" },
      lines: [],
      withholdingLineCount: 2,
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.equal(result.status, "READY");
    assert.ok(result.passedChecks.some((c: string) => c.includes("retención")));
  });

  it("G3. WITHHOLDING fails without withholding lines", () => {
    const result = runSriTechnicalChecklist({
      documentId: "wh-chk-fail",
      document: { ...baseChecklistDoc, documentType: "WITHHOLDING" },
      lines: [],
      withholdingLineCount: 0,
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.ok(result.blockingIssues.some((i: string) => i.includes("retención")));
  });

  it("G4. PURCHASE_SETTLEMENT passes checklist", () => {
    const result = runSriTechnicalChecklist({
      documentId: "set-chk",
      document: { ...baseChecklistDoc, documentType: "PURCHASE_SETTLEMENT" },
      lines: [{ itemName: "Producto", quantity: "5", unitPrice: "10" }],
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.equal(result.status, "READY");
    assert.ok(result.passedChecks.some((c: string) => c.includes("Liquidación")));
  });

  it("G5. REFERRAL_GUIDE passes without total or lines", () => {
    const result = runSriTechnicalChecklist({
      documentId: "rg-chk",
      document: { ...baseChecklistDoc, documentType: "REFERRAL_GUIDE", grandTotal: "0" },
      lines: [],
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.equal(result.status, "READY");
    assert.ok(result.passedChecks.some((c: string) => c.includes("Guía de remisión")));
  });

  it("G6. PURCHASE_SETTLEMENT requires supplier identification", () => {
    const result = runSriTechnicalChecklist({
      documentId: "set-chk-noid",
      document: { ...baseChecklistDoc, documentType: "PURCHASE_SETTLEMENT", customerIdentification: null },
      lines: [{ itemName: "P", quantity: "1", unitPrice: "10" }],
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: baseSequence,
    });
    assert.ok(result.blockingIssues.some((i: string) => i.includes("proveedor")));
  });

  it("G7. sequence label adapts to document type", () => {
    const result = runSriTechnicalChecklist({
      documentId: "wh-seq",
      document: { ...baseChecklistDoc, documentType: "WITHHOLDING" },
      lines: [],
      withholdingLineCount: 1,
      profile: baseProfile,
      establishment: baseEstab,
      issuePoint: baseIssuePoint,
      sequence: null,
    });
    assert.ok(result.blockingIssues.some((i: string) => i.includes("comprobante de retención")));
  });
});

// ── H. SRI Document Source Types ──────────────────────────────────────────────

describe("H. Prisma SriDocumentSourceType enum coverage", () => {
  it("H1. enum includes SALES_DEBIT_NOTE", () => {
    const { SriDocumentSourceType } = require("@prisma/client");
    assert.ok("SALES_DEBIT_NOTE" in SriDocumentSourceType);
  });

  it("H2. enum includes REFERRAL_GUIDE", () => {
    const { SriDocumentSourceType } = require("@prisma/client");
    assert.ok("REFERRAL_GUIDE" in SriDocumentSourceType);
  });

  it("H3. enum preserves existing values", () => {
    const { SriDocumentSourceType } = require("@prisma/client");
    assert.ok("BASIC_SALE" in SriDocumentSourceType);
    assert.ok("PURCHASE_WITHHOLDING" in SriDocumentSourceType);
    assert.ok("PURCHASE_SETTLEMENT" in SriDocumentSourceType);
    assert.ok("SALES_CREDIT_NOTE" in SriDocumentSourceType);
  });
});

// ── I. SRI Document Type enum ─────────────────────────────────────────────────

describe("I. Prisma SriDocumentType enum coverage", () => {
  it("I1. includes all 6 document types", () => {
    const { SriDocumentType } = require("@prisma/client");
    assert.ok("INVOICE" in SriDocumentType);
    assert.ok("CREDIT_NOTE" in SriDocumentType);
    assert.ok("DEBIT_NOTE" in SriDocumentType);
    assert.ok("WITHHOLDING" in SriDocumentType);
    assert.ok("REFERRAL_GUIDE" in SriDocumentType);
    assert.ok("PURCHASE_SETTLEMENT" in SriDocumentType);
  });
});

// ── J. SRI Flow Modules Structure ─────────────────────────────────────────────

describe("J. SRI flow module exports", () => {
  it("J1. debit-note-sri exports createDraftSriDocumentFromDebitNote and startSriFlowFromDebitNote", async () => {
    const mod = await import("./debit-note-sri");
    assert.equal(typeof mod.createDraftSriDocumentFromDebitNote, "function");
    assert.equal(typeof mod.startSriFlowFromDebitNote, "function");
  });

  it("J2. withholding-sri exports createDraftSriDocumentFromWithholding and startSriFlowFromWithholding", async () => {
    const mod = await import("./withholding-sri");
    assert.equal(typeof mod.createDraftSriDocumentFromWithholding, "function");
    assert.equal(typeof mod.startSriFlowFromWithholding, "function");
  });

  it("J3. settlement-sri exports createDraftSriDocumentFromSettlement and startSriFlowFromSettlement", async () => {
    const mod = await import("./settlement-sri");
    assert.equal(typeof mod.createDraftSriDocumentFromSettlement, "function");
    assert.equal(typeof mod.startSriFlowFromSettlement, "function");
  });

  it("J4. remission-guide-sri exports createDraftSriDocumentFromRemissionGuide and startSriFlowFromRemissionGuide", async () => {
    const mod = await import("./remission-guide-sri");
    assert.equal(typeof mod.createDraftSriDocumentFromRemissionGuide, "function");
    assert.equal(typeof mod.startSriFlowFromRemissionGuide, "function");
  });
});

// ── K. Shared Emission Engine Reuse ───────────────────────────────────────────

describe("K. Shared emission engine components", () => {
  it("K1. sri-signing-jobs module exists and exports createSriSigningJobForDocument", async () => {
    const mod = await import("./sri-signing-jobs");
    assert.equal(typeof mod.createSriSigningJobForDocument, "function");
  });

  it("K2. sri-submission-jobs module exists and exports createSriSubmissionJobForDocument", async () => {
    const mod = await import("./sri-submission-jobs");
    assert.equal(typeof mod.createSriSubmissionJobForDocument, "function");
  });

  it("K3. sri-submission-processor module exports processSubmissionJob and retryAuthorizationCheck", async () => {
    const mod = await import("./sri-submission-processor");
    assert.equal(typeof mod.processSubmissionJob, "function");
    assert.equal(typeof mod.retryAuthorizationCheck, "function");
  });

  it("K4. sri-soap-client module exports sendSignedXmlToSri and fetchAuthorizedXml", async () => {
    const mod = await import("./sri-soap-client");
    assert.equal(typeof mod.sendSignedXmlToSri, "function");
    assert.equal(typeof mod.fetchAuthorizedXml, "function");
  });

  it("K5. sri-email-delivery module exports deliverAuthorizedDocumentByEmail", async () => {
    const mod = await import("./sri-email-delivery");
    assert.equal(typeof mod.deliverAuthorizedDocumentByEmail, "function");
  });
});

// ── L. XML Version Verification ───────────────────────────────────────────────

describe("L. XML version verification against SRI standards", () => {
  it("L1. withholding v1 uses version 1.0.0", () => {
    const xml = buildWithholdingXml({
      documentId: "ver-wh1",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date(),
      supplier: { name: "P", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      lines: [{ taxType: "RENTA", code: "303", taxBase: 100, percentage: 1, retainedAmount: 1 }],
    });
    assert.ok(xml.includes('version="1.0.0"'));
  });

  it("L2. settlement uses version 1.1.0", () => {
    const xml = buildSettlementXml({
      documentId: "ver-set",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date(),
      supplier: { name: "P", identification: "1712345678" },
      lines: [{ description: "X", quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10, taxRate: 0, taxAmount: 0 }],
      subtotal: 10, discountTotal: 0, taxTotal: 0, grandTotal: 10,
      sriPaymentCode: "01",
    });
    assert.ok(xml.includes('version="1.1.0"'));
  });

  it("L3. debit note uses version 1.0.0", () => {
    const result = buildUnsignedSriDebitNoteXml({
      documentId: "ver-dn",
      profile: { legalName: "E", tradeName: null, ruc: "1793242481001", environment: "TEST", accountingRequired: false },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      sourceInvoice: { displayNumber: "001-001-000000001", issuedAt: new Date() },
      document: { customerName: "C", customerIdentification: "1712345678001", subtotal: "10", taxTotal: "1.5", grandTotal: "11.5", issuedAt: new Date(), createdAt: new Date() },
      reasons: [{ description: "R", amount: "10", taxRate: "15", taxAmount: "1.5" }],
    });
    assert.ok(result.xml.includes('version="1.0.0"'));
  });

  it("L4. remission guide uses version 1.1.0", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "ver-rg",
      profile: { legalName: "E", tradeName: null, ruc: "1793242481001", environment: "TEST", accountingRequired: false },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "Q",
      transporter: { name: "T", identification: "1712345678001", licensePlate: "ABC-123" },
      transportStartDate: new Date(),
      transportEndDate: new Date(),
      issuedAt: new Date(),
      recipients: [{ identification: "0912345678", name: "D", address: "G", transferReason: "V", items: [{ code: "X", description: "I", quantity: 1 }] }],
    });
    assert.ok(result.xml.includes('version="1.1.0"'));
  });
});

// ── M. Migration Verification ─────────────────────────────────────────────────

describe("M. Migration file integrity", () => {
  it("M1. Phase 4.5 migration file exists", async () => {
    const fs = await import("node:fs");
    const path = "prisma/migrations/20261207100000_phase_4_5_additional_documents/migration.sql";
    assert.ok(fs.existsSync(path), "Migration file should exist");
  });

  it("M2. migration adds SALES_DEBIT_NOTE to SriDocumentSourceType", async () => {
    const fs = await import("node:fs");
    const content = fs.readFileSync("prisma/migrations/20261207100000_phase_4_5_additional_documents/migration.sql", "utf-8");
    assert.ok(content.includes("SALES_DEBIT_NOTE"));
  });

  it("M3. migration adds REFERRAL_GUIDE to SriDocumentSourceType", async () => {
    const fs = await import("node:fs");
    const content = fs.readFileSync("prisma/migrations/20261207100000_phase_4_5_additional_documents/migration.sql", "utf-8");
    assert.ok(content.includes("REFERRAL_GUIDE"));
  });

  it("M4. preserves the five existing migrations", async () => {
    const fs = await import("node:fs");
    const expected = [
      "20261201120000_phase_1_2_cancellation_fields",
      "20261201130000_phase_1_3_refunds",
      "20261201140000_phase_2_treasury_close",
      "20261201150000_phase_3_sales_import",
      "20261203100000_phase_4_2_credit_note_sri",
    ];
    for (const name of expected) {
      assert.ok(
        fs.existsSync(`prisma/migrations/${name}/migration.sql`),
        `Migration ${name} should still exist`,
      );
    }
  });
});

// ── N. Restrictions Compliance ────────────────────────────────────────────────

describe("N. Restrictions compliance", () => {
  it("N1. no real SRI credentials in source files", async () => {
    const fs = await import("node:fs");
    const sourceFiles = [
      "lib/core/debit-note-sri.ts",
      "lib/core/withholding-sri.ts",
      "lib/core/settlement-sri.ts",
      "lib/core/remission-guide-sri.ts",
      "lib/core/sri-remission-guide-xml.ts",
    ];
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, "utf-8");
      assert.ok(!content.includes("SRI_REAL"), `${file} should not contain real SRI credentials`);
      assert.ok(!content.includes("password:"), `${file} should not contain hardcoded passwords`);
    }
  });

  it("N2. flow modules don't duplicate signing or SOAP clients", async () => {
    const fs = await import("node:fs");
    const files = [
      "lib/core/debit-note-sri.ts",
      "lib/core/withholding-sri.ts",
      "lib/core/settlement-sri.ts",
      "lib/core/remission-guide-sri.ts",
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      assert.ok(!content.includes("class.*SOAP"), `${file} should not create its own SOAP client`);
      assert.ok(!content.includes("signXml("), `${file} should not implement its own signing`);
      assert.ok(content.includes("createSriSigningJobForDocument") || content.includes("sri-signing-jobs"),
        `${file} should reuse the shared signing job system`);
    }
  });

  it("N3. XML builders include Facturom provider RUC", () => {
    const xml = buildWithholdingXml({
      documentId: "n3",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date(),
      supplier: { name: "P", identification: "1712345678001" },
      fiscalPeriod: "12/2026",
      lines: [{ taxType: "RENTA", code: "303", taxBase: 100, percentage: 1, retainedAmount: 1 }],
    });
    assert.ok(xml.includes("1793242481001"));
    assert.ok(xml.includes("FACTUROM"));
  });

  it("N4. debit note builder includes preliminary XML comment", () => {
    const result = buildUnsignedSriDebitNoteXml({
      documentId: "n4",
      profile: { legalName: "E", tradeName: null, ruc: "1793242481001", environment: "TEST", accountingRequired: false },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      sourceInvoice: { displayNumber: "001-001-000000001", issuedAt: new Date() },
      document: { customerName: "C", customerIdentification: "1712345678001", subtotal: "10", taxTotal: "1.5", grandTotal: "11.5", issuedAt: new Date(), createdAt: new Date() },
      reasons: [{ description: "R", amount: "10", taxRate: "15", taxAmount: "1.5" }],
    });
    assert.ok(result.xml.includes("PRELIMINAR") || result.xml.includes("NO FIRMADO"));
  });
});

// ── O. Existing Prisma Models ─────────────────────────────────────────────────

describe("O. Prisma model compatibility", () => {
  it("O1. SalesDebitNote model is importable", () => {
    const { Prisma } = require("@prisma/client");
    assert.ok(Prisma.SalesDebitNoteScalarFieldEnum);
  });

  it("O2. SriWithholdingLine model is importable", () => {
    const { Prisma } = require("@prisma/client");
    assert.ok(Prisma.SriWithholdingLineScalarFieldEnum);
  });

  it("O3. SriDocumentSequence supports all document types", () => {
    const { SriDocumentType } = require("@prisma/client");
    const types = ["INVOICE", "CREDIT_NOTE", "DEBIT_NOTE", "WITHHOLDING", "REFERRAL_GUIDE", "PURCHASE_SETTLEMENT"];
    for (const t of types) {
      assert.ok(t in SriDocumentType, `${t} should be in SriDocumentType`);
    }
  });
});

// ── P. XML Escaping and Security ──────────────────────────────────────────────

describe("P. XML escaping in builders", () => {
  it("P1. settlement XML escapes special characters", () => {
    const xml = buildSettlementXml({
      documentId: "esc-set",
      accessKey: "1".repeat(49),
      profile: baseWithholdingProfile,
      establishment: { code: "001", address: "Dir <especial> & 'comillas'" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      issuedAt: new Date(),
      supplier: { name: 'Proveedor "Test" & <Co>', identification: "1712345678" },
      lines: [{ description: "Item <especial>", quantity: 1, unitPrice: 10, discountAmount: 0, subtotal: 10, taxRate: 0, taxAmount: 0 }],
      subtotal: 10, discountTotal: 0, taxTotal: 0, grandTotal: 10,
      sriPaymentCode: "01",
    });
    assert.ok(!xml.includes("<especial>") || xml.includes("&lt;especial&gt;"));
    assert.ok(xml.includes("&amp;"));
  });

  it("P2. remission guide XML escapes transporter name", () => {
    const result = buildUnsignedSriRemissionGuideXml({
      documentId: "esc-rg",
      profile: { legalName: "E", tradeName: null, ruc: "1793242481001", environment: "TEST", accountingRequired: false },
      establishment: { code: "001", name: "P", address: "Q" },
      issuePoint: { code: "001" },
      sequentialNumber: 1,
      departureAddress: "Dir & <test>",
      transporter: { name: 'Trans "ABC"', identification: "1712345678001", licensePlate: "ABC-123" },
      transportStartDate: new Date(),
      transportEndDate: new Date(),
      issuedAt: new Date(),
      recipients: [{ identification: "0912345678", name: "D", address: "G", transferReason: "V", items: [{ code: "X", description: "I", quantity: 1 }] }],
    });
    assert.ok(result.xml.includes("&amp;"));
    assert.ok(result.xml.includes("&quot;") || result.xml.includes("Trans &quot;ABC&quot;"));
  });
});
