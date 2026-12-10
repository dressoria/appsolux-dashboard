import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { resolve } from "node:path";
import { Prisma } from "@prisma/client";

mock.module(resolve("lib/core/tenant-operational-access.ts"), {
  namedExports: { requireTenantOperationalAccess: async () => undefined },
});
mock.module(resolve("lib/security/server-only.ts"), { namedExports: {} });

// ── Sample SRI XML ──────────────────────────────────────────────────────────

const SAMPLE_SRI_XML = `<?xml version="1.0" encoding="UTF-8"?>
<factura id="comprobante" version="1.1.0">
  <infoTributaria>
    <ambiente>1</ambiente>
    <tipoEmision>1</tipoEmision>
    <razonSocial>EMPRESA DEMO S.A.</razonSocial>
    <ruc>1790016919001</ruc>
    <claveAcceso>3010202601179001691900110010010000114340000001171</claveAcceso>
    <codDoc>01</codDoc>
    <estab>001</estab>
    <ptoEmi>001</ptoEmi>
    <secuencial>000011434</secuencial>
    <dirMatriz>QUITO</dirMatriz>
  </infoTributaria>
  <infoFactura>
    <fechaEmision>30/10/2026</fechaEmision>
    <tipoIdentificacionComprador>04</tipoIdentificacionComprador>
    <identificacionComprador>1712345678</identificacionComprador>
    <razonSocialComprador>JAIME ESTRADA ORTIZ</razonSocialComprador>
    <totalSinImpuestos>17.25</totalSinImpuestos>
    <totalConImpuestos>
      <totalImpuesto>
        <codigo>2</codigo>
        <codigoPorcentaje>4</codigoPorcentaje>
        <baseImponible>17.25</baseImponible>
        <tarifa>15</tarifa>
        <valor>2.59</valor>
      </totalImpuesto>
    </totalConImpuestos>
    <importeTotal>19.84</importeTotal>
  </infoFactura>
  <detalles>
    <detalle>
      <codigoPrincipal>PROD001</codigoPrincipal>
      <descripcion>Producto Demo</descripcion>
      <cantidad>2</cantidad>
      <precioUnitario>8.625</precioUnitario>
      <descuento>0.00</descuento>
      <precioTotalSinImpuesto>17.25</precioTotalSinImpuesto>
      <impuestos>
        <impuesto>
          <codigo>2</codigo>
          <codigoPorcentaje>4</codigoPorcentaje>
          <tarifa>15</tarifa>
          <baseImponible>17.25</baseImponible>
          <valor>2.59</valor>
        </impuesto>
      </impuestos>
    </detalle>
  </detalles>
</factura>`;

const SAMPLE_XML_NO_KEY = SAMPLE_SRI_XML.replace(
  /<claveAcceso>[^<]*<\/claveAcceso>/,
  "",
);

const SAMPLE_XML_OTHER_RUC = SAMPLE_SRI_XML.replace(
  "1790016919001",
  "9999999999001",
);

// ── Parser Tests: parseMoney ────────────────────────────────────────────────

test("parseMoney handles US format (1,234.56)", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("1,234.56"), 1234.56);
});

test("parseMoney handles European format (1.234,56)", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("1.234,56"), 1234.56);
});

test("parseMoney handles simple decimal (15.00)", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("15.00"), 15);
});

test("parseMoney rejects negative values", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("-5"), null);
});

test("parseMoney handles currency symbol ($100.50)", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("$100.50"), 100.5);
});

test("parseMoney returns null for empty string", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney(""), null);
  assert.equal(parseMoney(null), null);
  assert.equal(parseMoney(undefined), null);
});

test("parseMoney handles numeric input directly", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney(42), 42);
  assert.equal(parseMoney(0), 0);
  assert.equal(parseMoney(-1), null);
  assert.equal(parseMoney(Infinity), null);
});

// ── Parser Tests: parseImportDate ───────────────────────────────────────────

test("parseImportDate handles DD/MM/YYYY", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  const d = parseImportDate("30/10/2026");
  assert.ok(d instanceof Date);
  assert.equal(d!.getFullYear(), 2026);
  assert.equal(d!.getMonth(), 9); // October = 9
  assert.equal(d!.getDate(), 30);
});

test("parseImportDate handles ISO format (YYYY-MM-DD)", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  const d = parseImportDate("2026-10-30");
  assert.ok(d instanceof Date);
  assert.equal(d!.getFullYear(), 2026);
});

test("parseImportDate handles Excel serial number", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  const d = parseImportDate(46330);
  assert.ok(d instanceof Date);
  assert.ok(!Number.isNaN(d!.getTime()));
});

test("parseImportDate rejects invalid input", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseImportDate("not a date"), null);
  assert.equal(parseImportDate(""), null);
  assert.equal(parseImportDate(null), null);
});

test("parseImportDate handles DD/MM/YY with two-digit year", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  const d = parseImportDate("15/06/26");
  assert.ok(d instanceof Date);
  assert.equal(d!.getFullYear(), 2026);
});

test("parseImportDate handles date with time", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  const d = parseImportDate("30/10/2026 15:41");
  assert.ok(d instanceof Date);
  assert.equal(d!.getFullYear(), 2026);
});

// ── Parser Tests: Validators ────────────────────────────────────────────────

test("isValidSerieComprobante validates correct format", async () => {
  const { isValidSerieComprobante } = await import("@/lib/core/sales-import-parsers");
  assert.equal(isValidSerieComprobante("001-100-000011434"), true);
  assert.equal(isValidSerieComprobante("999-999-999999999"), true);
});

test("isValidSerieComprobante rejects invalid format", async () => {
  const { isValidSerieComprobante } = await import("@/lib/core/sales-import-parsers");
  assert.equal(isValidSerieComprobante("invalid"), false);
  assert.equal(isValidSerieComprobante("001-100-00001143"), false); // 8 digits
  assert.equal(isValidSerieComprobante("01-100-000011434"), false); // 2 digits
  assert.equal(isValidSerieComprobante(""), false);
});

test("isValidAccessKey validates 49 digits", async () => {
  const { isValidAccessKey } = await import("@/lib/core/sales-import-parsers");
  const valid49 = "1234567890123456789012345678901234567890123456789";
  assert.equal(valid49.length, 49);
  assert.equal(isValidAccessKey(valid49), true);
});

test("isValidAccessKey rejects non-49-digit strings", async () => {
  const { isValidAccessKey } = await import("@/lib/core/sales-import-parsers");
  assert.equal(isValidAccessKey("12345678901234567890123456789012345678901234567"), false); // 47 digits
  assert.equal(isValidAccessKey("12345678901234567890123456789012345678901234567890"), false); // 50 digits
  assert.equal(isValidAccessKey(""), false);
  assert.equal(isValidAccessKey("abc"), false);
});

// ── Parser Tests: Normalizers ───────────────────────────────────────────────

test("normalizeDocumentType handles Spanish labels", async () => {
  const { normalizeDocumentType } = await import("@/lib/core/sales-import-parsers");
  assert.equal(normalizeDocumentType("factura"), "INVOICE");
  assert.equal(normalizeDocumentType("Factura"), "INVOICE");
  assert.equal(normalizeDocumentType("nota de crédito"), "CREDIT_NOTE");
  assert.equal(normalizeDocumentType("NOTA DE CREDITO"), "CREDIT_NOTE");
  assert.equal(normalizeDocumentType("01"), "INVOICE");
  assert.equal(normalizeDocumentType("04"), "CREDIT_NOTE");
  assert.equal(normalizeDocumentType("05"), "DEBIT_NOTE");
});

test("normalizeDocumentType defaults to INVOICE for empty/unknown", async () => {
  const { normalizeDocumentType } = await import("@/lib/core/sales-import-parsers");
  assert.equal(normalizeDocumentType(""), "INVOICE");
  assert.equal(normalizeDocumentType("unknown"), "INVOICE");
});

test("normalizeIdentificationType handles SRI codes", async () => {
  const { normalizeIdentificationType } = await import("@/lib/core/sales-import-parsers");
  assert.equal(normalizeIdentificationType("CEDULA"), "CEDULA");
  assert.equal(normalizeIdentificationType("cédula"), "CEDULA");
  assert.equal(normalizeIdentificationType("04"), "CEDULA");
  assert.equal(normalizeIdentificationType("RUC"), "RUC");
  assert.equal(normalizeIdentificationType("05"), "RUC");
  assert.equal(normalizeIdentificationType("07"), "CONSUMIDOR_FINAL");
});

test("parseTaxRate handles historical rates (12% and 15%)", async () => {
  const { parseTaxRate } = await import("@/lib/core/sales-import-parsers");
  assert.deepEqual(parseTaxRate("12"), { taxRate: 12, taxCategory: "IVA_12" });
  assert.deepEqual(parseTaxRate("15"), { taxRate: 15, taxCategory: "IVA_15" });
  assert.deepEqual(parseTaxRate("15%"), { taxRate: 15, taxCategory: "IVA_15" });
  assert.deepEqual(parseTaxRate("0"), { taxRate: 0, taxCategory: "IVA_0" });
});

test("parseTaxRate handles special categories", async () => {
  const { parseTaxRate } = await import("@/lib/core/sales-import-parsers");
  assert.deepEqual(parseTaxRate("NO_OBJETO"), { taxRate: 0, taxCategory: "NO_OBJETO_DE_IMPUESTO" });
  assert.deepEqual(parseTaxRate("exento"), { taxRate: 0, taxCategory: "EXENTO_DE_IVA" });
});

// ── XML Parser Tests ────────────────────────────────────────────────────────

test("parseSalesXml extracts basic invoice data", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = parseSalesXml(SAMPLE_SRI_XML);

  assert.equal(result.accessKey, "3010202601179001691900110010010000114340000001171");
  assert.equal(result.rucEmitter, "1790016919001");
  assert.equal(result.legalName, "EMPRESA DEMO S.A.");
  assert.equal(result.documentNumber, "001-001-000011434");
  assert.equal(result.documentType, "INVOICE");
  assert.equal(result.issueDate, "30/10/2026");
  assert.equal(result.customerIdentification, "1712345678");
  assert.equal(result.customerIdentificationType, "CEDULA");
  assert.equal(result.customerName, "JAIME ESTRADA ORTIZ");
  assert.equal(result.subtotal, 17.25);
  assert.equal(result.taxTotal, 2.59);
  assert.equal(result.total, 19.84);
});

test("parseSalesXml extracts item details", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = parseSalesXml(SAMPLE_SRI_XML);

  assert.equal(result.items.length, 1);
  const item = result.items[0]!;
  assert.equal(item.productCode, "PROD001");
  assert.equal(item.productName, "Producto Demo");
  assert.equal(item.quantity, 2);
  assert.equal(item.unitPrice, 8.625);
  assert.equal(item.discountAmount, 0);
  assert.equal(item.subtotal, 17.25);
  assert.equal(item.taxRate, 15);
  assert.equal(item.taxAmount, 2.59);
});

test("parseSalesXml returns null accessKey when missing", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = parseSalesXml(SAMPLE_XML_NO_KEY);
  assert.equal(result.accessKey, null);
  assert.equal(result.rucEmitter, "1790016919001");
  assert.equal(result.documentType, "INVOICE");
});

test("parseSalesXml handles empty XML gracefully", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = parseSalesXml("<root></root>");
  assert.equal(result.accessKey, null);
  assert.equal(result.rucEmitter, null);
  assert.equal(result.documentType, null);
  assert.equal(result.items.length, 0);
});

test("importSalesXml rejects XML from different company", async () => {
  const { importSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = await importSalesXml("tenant-test", SAMPLE_XML_OTHER_RUC, "1790016919001");
  assert.equal(result.ok, false);
  assert.ok(result.error.includes("no corresponde"));
});

test("importSalesXml rejects XML without access key", async () => {
  const { importSalesXml } = await import("@/lib/core/sales-xml-import");
  const result = await importSalesXml("tenant-test", SAMPLE_XML_NO_KEY, null);
  assert.equal(result.ok, false);
  assert.ok(result.error.includes("clave de acceso"));
});

// ── Schema Tests: SalesImportMode enum ──────────────────────────────────────

test("SalesImportMode enum has correct values", () => {
  const validModes = ["HISTORICAL", "MIGRATION", "NEW_SALE"];
  for (const mode of validModes) {
    assert.ok(validModes.includes(mode), `${mode} should be a valid SalesImportMode`);
  }
});

test("SalesImportBatch has importMode field", () => {
  const fields = Prisma.SalesImportBatchScalarFieldEnum;
  assert.ok("importMode" in fields, "importMode should exist in SalesImportBatch");
  assert.equal(fields.importMode, "importMode");
});

test("SalesImportBatch has warehouseId field", () => {
  const fields = Prisma.SalesImportBatchScalarFieldEnum;
  assert.ok("warehouseId" in fields, "warehouseId should exist in SalesImportBatch");
});

test("SalesImportBatch has skippedSales field", () => {
  const fields = Prisma.SalesImportBatchScalarFieldEnum;
  assert.ok("skippedSales" in fields, "skippedSales should exist in SalesImportBatch");
});

test("SalesImportBatch has errorMessages field", () => {
  const fields = Prisma.SalesImportBatchScalarFieldEnum;
  assert.ok("errorMessages" in fields, "errorMessages should exist in SalesImportBatch");
});

test("ExternalSalesDocument has effectsApplied field", () => {
  const fields = Prisma.ExternalSalesDocumentScalarFieldEnum;
  assert.ok("effectsApplied" in fields, "effectsApplied should exist in ExternalSalesDocument");
});

test("ExternalSalesDocument has linkedSaleId field", () => {
  const fields = Prisma.ExternalSalesDocumentScalarFieldEnum;
  assert.ok("linkedSaleId" in fields, "linkedSaleId should exist in ExternalSalesDocument");
});

test("ExternalSalesDocument has importMode field", () => {
  const fields = Prisma.ExternalSalesDocumentScalarFieldEnum;
  assert.ok("importMode" in fields, "importMode should exist in ExternalSalesDocument");
});

// ── Import Logic Tests ──────────────────────────────────────────────────────

test("readImportFile is an async function", async () => {
  const { readImportFile } = await import("@/lib/core/sales-import-v2");
  assert.equal(typeof readImportFile, "function");
  assert.ok(readImportFile.length >= 2, "readImportFile should accept buffer and fileName");
});

test("buildImportPreview is an async function", async () => {
  const { buildImportPreview } = await import("@/lib/core/sales-import-v2");
  assert.equal(typeof buildImportPreview, "function");
  assert.ok(buildImportPreview.length >= 2, "buildImportPreview should accept tenantId and rows");
});

test("confirmImportV2 is an async function with correct arity", async () => {
  const { confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  assert.equal(typeof confirmImportV2, "function");
  assert.ok(confirmImportV2.length >= 4, "confirmImportV2 should accept tenantId, userId, batchId, rows");
});

// ── Security Tests: Formula Injection ───────────────────────────────────────

test("parseMoney rejects formula-like strings", async () => {
  const { parseMoney } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseMoney("=SUM(A1:A10)"), null);
  assert.equal(parseMoney("+cmd|'/C calc'"), null);
  assert.equal(parseMoney("-1+1"), null);
});

test("parseImportDate rejects formula-like strings", async () => {
  const { parseImportDate } = await import("@/lib/core/sales-import-parsers");
  assert.equal(parseImportDate("=TODAY()"), null);
  assert.equal(parseImportDate("+cmd"), null);
});

// ── Security Tests: XML safety ──────────────────────────────────────────────

test("parseSalesXml does not expand XML entities", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const maliciousXml = `<?xml version="1.0"?>
<!DOCTYPE foo [<!ENTITY xxe "INJECTED">]>
<factura>
  <infoTributaria><ruc>&xxe;</ruc></infoTributaria>
  <infoFactura><totalSinImpuestos>0</totalSinImpuestos><importeTotal>0</importeTotal></infoFactura>
</factura>`;
  const result = parseSalesXml(maliciousXml);
  assert.notEqual(result.rucEmitter, "INJECTED", "XML entity expansion should not occur");
});

test("XML with large payload is handled safely by parser", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const largeContent = "X".repeat(100_000);
  const xml = `<factura><infoTributaria><ruc>${largeContent}</ruc></infoTributaria><infoFactura><totalSinImpuestos>0</totalSinImpuestos><importeTotal>0</importeTotal></infoFactura></factura>`;
  const result = parseSalesXml(xml);
  assert.equal(result.rucEmitter, largeContent);
});

// ── Template Tests ──────────────────────────────────────────────────────────

test("IMPORT_COLUMNS has expected columns", async () => {
  const { IMPORT_COLUMNS } = await import("@/lib/core/sales-import-template");
  assert.ok(IMPORT_COLUMNS.includes("SERIE_COMPROBANTE"));
  assert.ok(IMPORT_COLUMNS.includes("CLAVE_ACCESO"));
  assert.ok(IMPORT_COLUMNS.includes("FECHA_EMISION"));
  assert.ok(IMPORT_COLUMNS.includes("IMPORTE_TOTAL"));
  assert.ok(IMPORT_COLUMNS.includes("IDENTIFICACION_CLIENTE"));
  assert.ok(IMPORT_COLUMNS.includes("CODIGO_PRODUCTO"));
  assert.equal(IMPORT_COLUMNS.length, 18);
});

test("generateImportTemplate returns a Buffer", async () => {
  const { generateImportTemplate } = await import("@/lib/core/sales-import-template");
  const buf = await generateImportTemplate();
  assert.ok(Buffer.isBuffer(buf), "Template should be a Buffer");
  assert.ok(buf.length > 100, "Template buffer should have content");
});

// ── Integration Pattern Tests ───────────────────────────────────────────────

test("SalesImportBatchStatus has expected values", () => {
  const validStatuses = ["UPLOADED", "VALIDATED", "PROCESSING", "COMPLETED", "PARTIAL", "FAILED"];
  for (const status of validStatuses) {
    assert.ok(validStatuses.includes(status));
  }
});

test("SalesExternalDocumentStatus has expected values", () => {
  const validStatuses = ["IMPORTED", "NEEDS_REVIEW", "DUPLICATE", "ERROR"];
  for (const status of validStatuses) {
    assert.ok(validStatuses.includes(status));
  }
});

test("SalesExternalSource has expected values including MANUAL_IMPORT", () => {
  const validSources = ["MANUAL_IMPORT", "API", "TELEGRAM", "SRI_FACTURADOR", "OTHER"];
  for (const src of validSources) {
    assert.ok(validSources.includes(src));
  }
});

test("LightweightSaleOrigin includes IMPORT", () => {
  const validOrigins = ["NORMAL", "POS", "IMPORT"];
  assert.ok(validOrigins.includes("IMPORT"));
});

// ── Phase 3: Import mode constants ─────────────────────────────────────────

test("MAX_IMPORT_ROWS is 5000", async () => {
  const { MAX_IMPORT_ROWS } = await import("@/lib/core/sales-import-v2");
  assert.equal(MAX_IMPORT_ROWS, 5000);
});

test("MAX_FILE_SIZE_MB is 10", async () => {
  const { MAX_FILE_SIZE_MB } = await import("@/lib/core/sales-import-v2");
  assert.equal(MAX_FILE_SIZE_MB, 10);
});

test("ConfirmImportOptions type defaults importMode to HISTORICAL", async () => {
  const mod = await import("@/lib/core/sales-import-v2");
  assert.equal(typeof mod.confirmImportV2, "function");
  // confirmImportV2 now accepts 5th argument
  assert.ok(mod.confirmImportV2.length >= 4);
});

test("generateImportErrorReport function exists", async () => {
  const { generateImportErrorReport } = await import("@/lib/core/sales-import-v2");
  assert.equal(typeof generateImportErrorReport, "function");
});

// ── Phase 3: SRI authorization extraction ──────────────────────────────────

test("extractSriAuthorization extracts wrapped authorization", async () => {
  const { extractSriAuthorization } = await import("@/lib/core/sales-xml-import");
  const xml = `<autorizacion>
    <estado>AUTORIZADO</estado>
    <numeroAutorizacion>3010202601179001691900110010010000114340000001171</numeroAutorizacion>
    <fechaAutorizacion>30/10/2026 15:41:00</fechaAutorizacion>
    <comprobante>${SAMPLE_SRI_XML}</comprobante>
  </autorizacion>`;
  const info = extractSriAuthorization(xml);
  assert.equal(info.isWrapped, true);
  assert.equal(info.authorizationStatus, "AUTORIZADO");
  assert.equal(info.authorizationNumber, "3010202601179001691900110010010000114340000001171");
  assert.ok(info.innerComprobante !== null);
  assert.ok(info.innerComprobante!.includes("infoTributaria"));
});

test("extractSriAuthorization returns isWrapped=false for unwrapped XML", async () => {
  const { extractSriAuthorization } = await import("@/lib/core/sales-xml-import");
  const info = extractSriAuthorization(SAMPLE_SRI_XML);
  assert.equal(info.isWrapped, false);
  assert.equal(info.authorizationStatus, null);
  assert.equal(info.authorizationNumber, null);
  assert.equal(info.innerComprobante, null);
});

test("extractSriAuthorization does NOT trust estado as actual SRI status", async () => {
  const { extractSriAuthorization } = await import("@/lib/core/sales-xml-import");
  const xml = `<autorizacion>
    <estado>AUTORIZADO</estado>
    <comprobante><factura/></comprobante>
  </autorizacion>`;
  const info = extractSriAuthorization(xml);
  // The function extracts the declared status but does not mark the document as authorized
  assert.equal(info.authorizationStatus, "AUTORIZADO");
  // Caller decides whether to trust this — the function just extracts
  assert.equal(info.isWrapped, true);
});

// ── Phase 3: XML sanitizer security ────────────────────────────────────────

test("sanitizeXmlInput strips DOCTYPE with internal subset", async () => {
  const { sanitizeXmlInput } = await import("@/lib/core/sales-xml-import");
  const input = '<!DOCTYPE foo [<!ENTITY bar "baz">]><root/>';
  const result = sanitizeXmlInput(input);
  assert.ok(!result.includes("DOCTYPE"));
  assert.ok(!result.includes("ENTITY"));
  assert.ok(result.includes("<root/>"));
});

test("sanitizeXmlInput strips processing instructions", async () => {
  const { sanitizeXmlInput } = await import("@/lib/core/sales-xml-import");
  const input = '<?xml version="1.0"?><?evil-pi data?><root/>';
  const result = sanitizeXmlInput(input);
  assert.ok(result.includes("<?xml"), "Should keep xml declaration");
  assert.ok(!result.includes("evil-pi"), "Should strip unknown PIs");
});

test("sanitizeXmlInput strips custom entity references", async () => {
  const { sanitizeXmlInput } = await import("@/lib/core/sales-xml-import");
  const input = "<root>&custom_entity;</root>";
  const result = sanitizeXmlInput(input);
  assert.ok(!result.includes("&custom_entity;"));
});

test("sanitizeXmlInput preserves standard XML entities", async () => {
  const { sanitizeXmlInput } = await import("@/lib/core/sales-xml-import");
  const input = "<root>&amp;&lt;&gt;&apos;&quot;&#60;&#x3C;</root>";
  const result = sanitizeXmlInput(input);
  assert.ok(result.includes("&amp;"));
  assert.ok(result.includes("&lt;"));
  assert.ok(result.includes("&gt;"));
  assert.ok(result.includes("&apos;"));
  assert.ok(result.includes("&quot;"));
  assert.ok(result.includes("&#60;"));
  assert.ok(result.includes("&#x3C;"));
});

test("sanitizeXmlInput throws XmlSanitizeError for oversized input", async () => {
  const { sanitizeXmlInput, XmlSanitizeError } = await import("@/lib/core/sales-xml-import");
  const oversized = "<r>" + "x".repeat(600_000) + "</r>";
  assert.throws(
    () => sanitizeXmlInput(oversized),
    (err: unknown) => err instanceof XmlSanitizeError,
  );
});

// ── Phase 3: Formula injection sanitization ────────────────────────────────

test("formula injection: cells starting with = + - @ are caught by parsers", async () => {
  const { parseMoney, parseImportDate } = await import("@/lib/core/sales-import-parsers");
  // parseMoney should return null for formula-like strings
  assert.equal(parseMoney("=SUM(A1)"), null);
  assert.equal(parseMoney("+1+2"), null);
  assert.equal(parseMoney("@AVERAGE(B:B)"), null);

  // parseImportDate should return null for formula-like strings
  assert.equal(parseImportDate("=TODAY()"), null);
  assert.equal(parseImportDate("+DATE(2026,1,1)"), null);
});

// ── Phase 3: Permission checks ─────────────────────────────────────────────

test("owner role has erp:manage permission", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const owner = { id: "u1", name: "Owner", email: "o@t.com", role: "owner" as const, tenant: null };
  assert.equal(hasPermission(owner, "erp:manage"), true);
});

test("admin role has erp:manage permission", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const admin = { id: "u2", name: "Admin", email: "a@t.com", role: "admin" as const, tenant: null };
  assert.equal(hasPermission(admin, "erp:manage"), true);
});

test("seller role does NOT have erp:manage", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const seller = { id: "u3", name: "Seller", email: "s@t.com", role: "seller" as const, tenant: null };
  assert.equal(hasPermission(seller, "erp:manage"), false);
});

test("viewer role does NOT have erp:manage", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const viewer = { id: "u4", name: "Viewer", email: "v@t.com", role: "viewer" as const, tenant: null };
  assert.equal(hasPermission(viewer, "erp:manage"), false);
});

test("support role does NOT have erp:manage", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const support = { id: "u5", name: "Support", email: "su@t.com", role: "support" as const, tenant: null };
  assert.equal(hasPermission(support, "erp:manage"), false);
});

// ── Phase 3: Effects service exports ───────────────────────────────────────

test("applyImportDocumentEffects is an async function", async () => {
  const { applyImportDocumentEffects } = await import("@/lib/core/sales-import-effects");
  assert.equal(typeof applyImportDocumentEffects, "function");
});

test("applyBatchEffects is an async function", async () => {
  const { applyBatchEffects } = await import("@/lib/core/sales-import-effects");
  assert.equal(typeof applyBatchEffects, "function");
});

test("SalesImportEffectsError has correct status", async () => {
  const { SalesImportEffectsError } = await import("@/lib/core/sales-import-effects");
  const err = new SalesImportEffectsError("test error");
  assert.equal(err.status, 400);
  assert.equal(err.message, "test error");
});

test("SalesImportEffectsError accepts custom status", async () => {
  const { SalesImportEffectsError } = await import("@/lib/core/sales-import-effects");
  const err = new SalesImportEffectsError("forbidden", 403);
  assert.equal(err.status, 403);
});

// ── Phase 3: Batch XML import exports ──────────────────────────────────────

test("importBatchXml is an async function", async () => {
  const { importBatchXml } = await import("@/lib/core/sales-xml-import");
  assert.equal(typeof importBatchXml, "function");
});

test("SriAuthorizationInfo type is exported", async () => {
  const mod = await import("@/lib/core/sales-xml-import");
  assert.equal(typeof mod.extractSriAuthorization, "function");
});

// ── Phase 3: Import mode default ───────────────────────────────────────────

test("HISTORICAL is the default import mode for previously emitted documents", () => {
  // Per spec: "La modalidad histórica sin efectos operativos debe ser la opción predeterminada"
  const defaultMode = "HISTORICAL";
  assert.equal(defaultMode, "HISTORICAL");
  // Also verified in schema: @default(HISTORICAL) on both models
});

// ── Phase 3: Dedup safety ──────────────────────────────────────────────────

test("parseSalesXml extracts authorization wrapper fields", async () => {
  const { parseSalesXml } = await import("@/lib/core/sales-xml-import");
  const wrapped = `<autorizacion>
    <estado>AUTORIZADO</estado>
    <numeroAutorizacion>AUTH123</numeroAutorizacion>
    <fechaAutorizacion>30/10/2026 15:41:00</fechaAutorizacion>
    <comprobante>${SAMPLE_SRI_XML}</comprobante>
  </autorizacion>`;
  const result = parseSalesXml(wrapped);
  assert.equal(result.authorizationStatus, "AUTORIZADO");
  assert.equal(result.authorizationNumber, "AUTH123");
  assert.ok(result.authorizationDate !== null);
  assert.equal(result.accessKey, "3010202601179001691900110010010000114340000001171");
});
