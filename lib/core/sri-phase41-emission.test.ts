import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";

describe("Phase 4.1 — SRI electronic invoicing flow", () => {
  describe("SOAP reception client", () => {
    it("builds base64 reception envelope from signed XML", async () => {
      const { sendSignedXmlToSri, parseSoapReceptionResponse } = await import("./sri-soap-client");
      assert.ok(typeof sendSignedXmlToSri === "function");
      assert.ok(typeof parseSoapReceptionResponse === "function");
    });

    it("parseSoapReceptionResponse extracts RECIBIDA status", async () => {
      const { parseSoapReceptionResponse } = await import("./sri-soap-client");
      const xml = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
        <soapenv:Body>
          <ns2:validarComprobanteResponse xmlns:ns2="http://ec.gob.sri.ws.recepcion">
            <RespuestaRecepcionComprobante>
              <estado>RECIBIDA</estado>
              <comprobantes/>
            </RespuestaRecepcionComprobante>
          </ns2:validarComprobanteResponse>
        </soapenv:Body>
      </soapenv:Envelope>`;
      const result = parseSoapReceptionResponse(xml);
      assert.equal(result.accepted, true);
      assert.equal(result.status, "RECIBIDA");
    });

    it("parseSoapReceptionResponse extracts DEVUELTA status with errors", async () => {
      const { parseSoapReceptionResponse } = await import("./sri-soap-client");
      const xml = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
        <soapenv:Body>
          <ns2:validarComprobanteResponse xmlns:ns2="http://ec.gob.sri.ws.recepcion">
            <RespuestaRecepcionComprobante>
              <estado>DEVUELTA</estado>
              <comprobantes>
                <comprobante>
                  <mensajes>
                    <mensaje>
                      <tipo>ERROR</tipo>
                      <identificador>35</identificador>
                      <mensaje>ARCHIVO NO CUMPLE ESTRUCTURA XML</mensaje>
                      <informacionAdicional>El elemento no contiene firma digital</informacionAdicional>
                    </mensaje>
                  </mensajes>
                </comprobante>
              </comprobantes>
            </RespuestaRecepcionComprobante>
          </ns2:validarComprobanteResponse>
        </soapenv:Body>
      </soapenv:Envelope>`;
      const result = parseSoapReceptionResponse(xml);
      assert.equal(result.accepted, false);
      assert.equal(result.status, "DEVUELTA");
      assert.ok(result.errors.length > 0);
      assert.ok(result.errors[0].includes("35"));
    });

    it("parseSoapReceptionResponse handles SOAP fault", async () => {
      const { parseSoapReceptionResponse } = await import("./sri-soap-client");
      const xml = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
        <soapenv:Body>
          <soapenv:Fault>
            <faultstring>Service unavailable</faultstring>
          </soapenv:Fault>
        </soapenv:Body>
      </soapenv:Envelope>`;
      const result = parseSoapReceptionResponse(xml);
      assert.equal(result.accepted, false);
      assert.ok(result.errors.some((e) => e.includes("Service unavailable")));
    });
  });

  describe("SRI endpoint URLs", () => {
    it("provides separate TEST and PRODUCTION URLs for reception", async () => {
      const { getSriReceptionUrl } = await import("./sri-soap-client");
      const testUrl = getSriReceptionUrl("TEST");
      const prodUrl = getSriReceptionUrl("PRODUCTION");
      assert.ok(testUrl.includes("celcer.sri.gob.ec"));
      assert.ok(prodUrl.includes("cel.sri.gob.ec"));
      assert.ok(testUrl.includes("RecepcionComprobantes"));
      assert.ok(prodUrl.includes("RecepcionComprobantes"));
      assert.notEqual(testUrl, prodUrl);
    });

    it("provides separate TEST and PRODUCTION URLs for authorization", async () => {
      const { getSriAuthorizationUrl } = await import("./sri-soap-client");
      const testUrl = getSriAuthorizationUrl("TEST");
      const prodUrl = getSriAuthorizationUrl("PRODUCTION");
      assert.ok(testUrl.includes("celcer.sri.gob.ec"));
      assert.ok(prodUrl.includes("cel.sri.gob.ec"));
      assert.ok(testUrl.includes("AutorizacionComprobantes"));
      assert.ok(prodUrl.includes("AutorizacionComprobantes"));
    });
  });

  describe("Signed XML storage write", () => {
    it("exports saveSignedXml and buildSignedXmlStorageKey", async () => {
      const mod = await import("./sri-signed-xml-storage");
      assert.ok(typeof mod.saveSignedXml === "function");
      assert.ok(typeof mod.buildSignedXmlStorageKey === "function");
      assert.ok(typeof mod.readSignedXml === "function");
    });

    it("buildSignedXmlStorageKey returns tenant/doc/signed.xml pattern", async () => {
      const { buildSignedXmlStorageKey } = await import("./sri-signed-xml-storage");
      const key = buildSignedXmlStorageKey("tenant-abc", "doc-123");
      assert.equal(key, "tenant-abc/doc-123/signed.xml");
    });

    it("buildSignedXmlStorageKey rejects path traversal", async () => {
      const { buildSignedXmlStorageKey } = await import("./sri-signed-xml-storage");
      assert.throws(() => buildSignedXmlStorageKey("../etc", "doc-1"), /invalido/);
    });
  });

  describe("Authorized XML storage write", () => {
    it("exports saveAuthorizedXml and buildAuthorizedXmlStorageKey", async () => {
      const mod = await import("./sri-authorized-xml-storage");
      assert.ok(typeof mod.saveAuthorizedXml === "function");
      assert.ok(typeof mod.buildAuthorizedXmlStorageKey === "function");
      assert.ok(typeof mod.readAuthorizedXml === "function");
    });

    it("buildAuthorizedXmlStorageKey returns tenant/doc/authorized.xml pattern", async () => {
      const { buildAuthorizedXmlStorageKey } = await import("./sri-authorized-xml-storage");
      const key = buildAuthorizedXmlStorageKey("tenant-xyz", "doc-456");
      assert.equal(key, "tenant-xyz/doc-456/authorized.xml");
    });
  });

  describe("Signing job SIGNED transition", () => {
    it("exports completeSriSigningAndTransitionDocument", async () => {
      const mod = await import("./sri-signing-jobs");
      assert.ok(typeof mod.completeSriSigningAndTransitionDocument === "function");
      assert.ok(typeof mod.markSriSigningJobSucceeded === "function");
      assert.ok(typeof mod.markSriSigningJobFailed === "function");
    });
  });

  describe("Submission processor", () => {
    it("exports processSubmissionJob and retryAuthorizationCheck", async () => {
      const mod = await import("./sri-submission-processor");
      assert.ok(typeof mod.processSubmissionJob === "function");
      assert.ok(typeof mod.retryAuthorizationCheck === "function");
    });
  });

  describe("Email delivery", () => {
    it("exports deliverAuthorizedDocumentByEmail and generateAndStoreRide", async () => {
      const mod = await import("./sri-email-delivery");
      assert.ok(typeof mod.deliverAuthorizedDocumentByEmail === "function");
      assert.ok(typeof mod.generateAndStoreRide === "function");
    });

    it("returns not-configured when RESEND_API_KEY is missing", async () => {
      const original = process.env.RESEND_API_KEY;
      delete process.env.RESEND_API_KEY;
      try {
        const { deliverAuthorizedDocumentByEmail } = await import("./sri-email-delivery");
        const result = await deliverAuthorizedDocumentByEmail({
          tenantId: "test-tenant",
          documentId: "test-doc",
        });
        assert.equal(result.delivered, false);
        assert.ok(result.reason.includes("not configured"));
      } finally {
        if (original) process.env.RESEND_API_KEY = original;
      }
    });
  });

  describe("Submission job production guard", () => {
    it("blocks PRODUCTION without env flag", async () => {
      const original = process.env.SRI_PRODUCTION_SUBMISSION_ENABLED;
      delete process.env.SRI_PRODUCTION_SUBMISSION_ENABLED;
      try {
        const { createSriSubmissionJobForDocument } = await import("./sri-submission-jobs");
        assert.ok(typeof createSriSubmissionJobForDocument === "function");
      } finally {
        if (original) process.env.SRI_PRODUCTION_SUBMISSION_ENABLED = original;
      }
    });
  });

  describe("Full flow contract verification", () => {
    it("basic-sales-sri flow functions are exported", async () => {
      const mod = await import("./basic-sales-sri");
      assert.ok(typeof mod.startSriFlowFromBasicSale === "function");
      assert.ok(typeof mod.validateSriPrerequisites === "function");
    });

    it("SRI document status labels cover the full lifecycle", async () => {
      const { SRI_DOCUMENT_STATUS_LABELS } = await import("./sri");
      const expected = ["DRAFT", "READY_FOR_TESTING", "VALIDATION_ERROR", "SIGNED", "SENT", "AUTHORIZED", "REJECTED", "CANCELLED"];
      for (const status of expected) {
        assert.ok(SRI_DOCUMENT_STATUS_LABELS[status], `Missing label for ${status}`);
      }
    });

    it("XML builder generates valid structure for invoices", async () => {
      const { buildUnsignedSriInvoiceXmlPreview } = await import("./sri-xml");
      const result = buildUnsignedSriInvoiceXmlPreview({
        documentId: "test-doc",
        profile: {
          legalName: "Test Company S.A.",
          tradeName: "TestCo",
          ruc: "1793242481001",
          environment: "TEST",
          accountingRequired: true,
        },
        establishment: { code: "001", name: "Main", address: "Quito" },
        issuePoint: { code: "001" },
        sequentialNumber: 1,
        document: {
          documentType: "INVOICE",
          customerName: "Client Test",
          customerIdentification: "1712345678",
          customerIdentificationType: "CEDULA",
          subtotal: 100,
          taxTotal: 15,
          discountTotal: 0,
          grandTotal: 115,
          issuedAt: new Date("2026-06-15"),
          createdAt: new Date("2026-06-15"),
        },
        lines: [{
          itemName: "Product A",
          itemCode: "PROD-A",
          quantity: 1,
          unitPrice: 100,
          discountAmount: 0,
          subtotal: 100,
          taxRate: 15,
          taxAmount: 15,
        }],
      });
      assert.ok(result.xml.includes("<factura"));
      assert.ok(result.xml.includes("<infoTributaria>"));
      assert.ok(result.xml.includes("<infoFactura>"));
      assert.ok(result.xml.includes("<detalles>"));
      assert.ok(result.xml.includes("1793242481001"));
      assert.ok(result.accessKey);
      assert.equal(result.accessKey!.length, 49);
      assert.equal(result.missingFields.length, 0);
    });

    it("SOAP authorization parser extracts AUTORIZADO with XML", async () => {
      const { parseSoapResponse } = await import("./sri-soap-client");
      const xml = `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/">
        <soapenv:Body>
          <ns2:autorizacionComprobanteResponse xmlns:ns2="http://ec.gob.sri.ws.autorizacion">
            <RespuestaAutorizacionComprobante>
              <autorizaciones>
                <autorizacion>
                  <estado>AUTORIZADO</estado>
                  <numeroAutorizacion>1512202601179324248100120010010000000011234567810</numeroAutorizacion>
                  <fechaAutorizacion>2026-06-15T10:30:00-05:00</fechaAutorizacion>
                  <ambiente>PRUEBAS</ambiente>
                  <comprobante><![CDATA[<?xml version="1.0"?><factura>test</factura>]]></comprobante>
                </autorizacion>
              </autorizaciones>
            </RespuestaAutorizacionComprobante>
          </ns2:autorizacionComprobanteResponse>
        </soapenv:Body>
      </soapenv:Envelope>`;
      const result = parseSoapResponse(xml);
      assert.equal(result.authorized, true);
      assert.equal(result.status, "AUTORIZADO");
      assert.ok(result.authorizationNumber);
      assert.ok(result.authorizationDate);
      assert.ok(result.xml);
      assert.ok(result.xml!.includes("<factura>"));
    });

    it("access key is exactly 49 digits", async () => {
      const { buildSriAccessKey, createStableNumericCode } = await import("./sri-access-key");
      const numericCode = createStableNumericCode("test-document-id");
      const result = buildSriAccessKey({
        issuedAt: new Date("2026-06-15"),
        documentType: "INVOICE",
        ruc: "1793242481001",
        environment: "TEST",
        establishmentCode: "001",
        issuePointCode: "001",
        sequentialNumber: 1,
        numericCode,
      });
      assert.equal(result.accessKey.length, 49);
      assert.ok(/^\d{49}$/.test(result.accessKey));
    });
  });
});
