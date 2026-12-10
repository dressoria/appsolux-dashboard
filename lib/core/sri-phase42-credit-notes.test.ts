import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("Phase 4.2 — Credit notes and annulments", () => {

  describe("Credit note XML builder", () => {
    it("builds valid notaCredito XML with codDoc 04", async () => {
      const { buildUnsignedSriCreditNoteXml } = await import("./sri-credit-note-xml");
      const result = buildUnsignedSriCreditNoteXml({
        documentId: "cn-test-001",
        profile: {
          legalName: "BICODEX SYSTEMS S.A.S.",
          tradeName: "Facturom",
          ruc: "1793242481001",
          environment: "TEST",
          accountingRequired: true,
        },
        establishment: { code: "001", name: "Main", address: "Quito" },
        issuePoint: { code: "001" },
        sequentialNumber: 1,
        sourceInvoice: {
          displayNumber: "001-001-000000042",
          issuedAt: new Date("2026-11-15"),
        },
        document: {
          customerName: "Juan Pérez",
          customerIdentification: "1712345678",
          customerIdentificationType: "CEDULA",
          reason: "Devolución de mercadería defectuosa",
          subtotal: 100,
          taxTotal: 15,
          grandTotal: 115,
          issuedAt: new Date("2026-12-01"),
          createdAt: new Date("2026-12-01"),
        },
        lines: [{
          itemName: "Producto A",
          itemCode: "PROD-A",
          quantity: 1,
          unitPrice: 100,
          discountAmount: 0,
          subtotal: 100,
          taxRate: 15,
          taxAmount: 15,
        }],
      });
      assert.ok(result.xml.includes("<notaCredito"));
      assert.ok(result.xml.includes("<codDoc>04</codDoc>"));
      assert.ok(result.xml.includes("<infoTributaria>"));
      assert.ok(result.xml.includes("<infoNotaCredito>"));
      assert.ok(result.xml.includes("<detalles>"));
      assert.ok(result.xml.includes("<motivo>"));
      assert.ok(result.xml.includes("Devolución de mercadería defectuosa"));
      assert.ok(result.xml.includes("<codDocModificado>01</codDocModificado>"));
      assert.ok(result.xml.includes("<numDocModificado>001-001-000000042</numDocModificado>"));
      assert.ok(result.xml.includes("1793242481001"));
      assert.ok(result.accessKey);
      assert.equal(result.accessKey!.length, 49);
      assert.equal(result.missingFields.length, 0);
    });

    it("generates access key with document type code 04", async () => {
      const { buildSriAccessKey, createStableNumericCode } = await import("./sri-access-key");
      const numericCode = createStableNumericCode("cn-access-key-test");
      const result = buildSriAccessKey({
        issuedAt: new Date("2026-12-01"),
        documentType: "CREDIT_NOTE",
        ruc: "1793242481001",
        environment: "TEST",
        establishmentCode: "001",
        issuePointCode: "001",
        sequentialNumber: 1,
        numericCode,
      });
      assert.equal(result.accessKey.length, 49);
      assert.ok(/^\d{49}$/.test(result.accessKey));
      // Byte 9-10 should be "04" for CREDIT_NOTE
      assert.equal(result.accessKey.substring(8, 10), "04");
    });

    it("XML includes source invoice date and number", async () => {
      const { buildUnsignedSriCreditNoteXml } = await import("./sri-credit-note-xml");
      const result = buildUnsignedSriCreditNoteXml({
        documentId: "cn-src-test",
        profile: {
          legalName: "Test Co",
          tradeName: null,
          ruc: "1793242481001",
          environment: "TEST",
          accountingRequired: false,
        },
        establishment: { code: "002", name: "Branch", address: "Guayaquil" },
        issuePoint: { code: "003" },
        sequentialNumber: 5,
        sourceInvoice: {
          displayNumber: "002-003-000000100",
          issuedAt: new Date("2026-10-20"),
        },
        document: {
          customerName: "Maria López",
          customerIdentification: "0912345678001",
          customerIdentificationType: "RUC",
          reason: "Descuento por volumen",
          subtotal: 50,
          taxTotal: 7.5,
          grandTotal: 57.5,
          issuedAt: new Date("2026-12-02"),
          createdAt: new Date("2026-12-02"),
        },
        lines: [{
          itemName: "Servicio B",
          itemCode: "SVC-B",
          quantity: 1,
          unitPrice: 50,
          discountAmount: 0,
          subtotal: 50,
          taxRate: 15,
          taxAmount: 7.5,
        }],
      });
      assert.ok(result.xml.includes("<fechaEmisionDocSustento>"));
      assert.ok(result.xml.includes("<numDocModificado>002-003-000000100</numDocModificado>"));
    });
  });

  describe("Credit note SRI flow module", () => {
    it("exports createDraftSriDocumentFromCreditNote and startSriFlowFromCreditNote", async () => {
      const mod = await import("./credit-note-sri");
      assert.ok(typeof mod.createDraftSriDocumentFromCreditNote === "function");
      assert.ok(typeof mod.startSriFlowFromCreditNote === "function");
    });
  });

  describe("Credit note effects module", () => {
    it("exports applyCreditNoteEffects and syncCreditNoteStatusFromSriDocument", async () => {
      const mod = await import("./credit-note-effects");
      assert.ok(typeof mod.applyCreditNoteEffects === "function");
      assert.ok(typeof mod.syncCreditNoteStatusFromSriDocument === "function");
      assert.ok(typeof mod.CreditNoteEffectsError === "function");
    });
  });

  describe("SRI technical checklist supports credit notes", () => {
    it("checklist passes for CREDIT_NOTE document type", async () => {
      const { runSriTechnicalChecklist } = await import("./sri-technical-checklist");
      const result = runSriTechnicalChecklist({
        documentId: "test-cn-checklist",
        profile: {
          legalName: "Test Co",
          ruc: "1793242481001",
          environment: "TEST",
        },
        establishment: { code: "001", name: "Main" },
        issuePoint: { code: "001" },
        sequence: { isActive: true, currentNumber: 1 },
        document: {
          documentType: "CREDIT_NOTE",
          status: "DRAFT",
          sequenceId: null,
          grandTotal: 115,
          sequentialNumber: null,
          accessKey: null,
          customerName: "Client Test",
          customerIdentification: "1712345678",
          customerEmail: "test@test.com",
          issuedAt: new Date("2026-12-01"),
          createdAt: new Date("2026-12-01"),
        },
        lines: [{ itemName: "Product A", quantity: 1, unitPrice: 100 }],
      });
      const docTypeCheck = result.items.find((c) => c.key === "doc_type");
      assert.ok(docTypeCheck, "doc_type check should exist");
      assert.equal(docTypeCheck!.status, "PASS", "CREDIT_NOTE should pass doc_type check");
    });
  });

  describe("Clerk-independent routes include SRI internal paths", () => {
    it("internal SRI routes bypass Clerk", async () => {
      const { isClerkIndependentRoute } = await import("@/lib/security/clerk-independent-routes");
      assert.ok(isClerkIndependentRoute("/api/internal/sri/signing/claim"));
      assert.ok(isClerkIndependentRoute("/api/internal/sri/signing/complete"));
      assert.ok(isClerkIndependentRoute("/api/internal/sri/submission/claim"));
      assert.ok(isClerkIndependentRoute("/api/internal/sri/submission/process"));
      assert.ok(isClerkIndependentRoute("/api/internal/sri/cancellations/confirm"));
      assert.ok(isClerkIndependentRoute("/api/cron/sri-process-jobs"));
      assert.ok(isClerkIndependentRoute("/api/cron/sales-sri-sync"));
    });

    it("dashboard routes still require Clerk", async () => {
      const { isClerkIndependentRoute } = await import("@/lib/security/clerk-independent-routes");
      assert.ok(!isClerkIndependentRoute("/api/facturacion/credit-notes"));
      assert.ok(!isClerkIndependentRoute("/api/sri/documents/from-credit-note"));
      assert.ok(!isClerkIndependentRoute("/facturacion/sales"));
    });
  });

  describe("SRI cancellation eligibility", () => {
    it("exports checkCancellationEligibility and requestSriInvoiceCancellation", async () => {
      const mod = await import("./sri-cancellation");
      assert.ok(typeof mod.checkCancellationEligibility === "function");
      assert.ok(typeof mod.requestSriInvoiceCancellation === "function");
      assert.ok(typeof mod.finalizeSriInvoiceCancellation === "function");
      assert.ok(typeof mod.getDeadlineDate === "function");
    });

    it("deadline is day 7 of next month ECT", async () => {
      const { getDeadlineDate } = await import("./sri-cancellation");
      const deadline = getDeadlineDate(new Date("2026-11-15T10:00:00-05:00"));
      // Should be Dec 7, 2026 at 23:59:59 ECT = Dec 8 at 04:59:59 UTC
      assert.equal(deadline.getUTCFullYear(), 2026);
      assert.equal(deadline.getUTCMonth(), 11); // December = 11
      assert.equal(deadline.getUTCDate(), 8);
      assert.equal(deadline.getUTCHours(), 4);
    });

    it("December authorization deadline is January of next year", async () => {
      const { getDeadlineDate } = await import("./sri-cancellation");
      const deadline = getDeadlineDate(new Date("2026-12-20T10:00:00-05:00"));
      assert.equal(deadline.getUTCFullYear(), 2027);
      assert.equal(deadline.getUTCMonth(), 0); // January = 0
    });
  });

  describe("SriDocumentSourceType includes SALES_CREDIT_NOTE", () => {
    it("Prisma accepts SALES_CREDIT_NOTE as valid source type", async () => {
      const { readFile } = await import("node:fs/promises");
      const schema = await readFile(new URL("../../prisma/schema.prisma", import.meta.url), "utf8");
      assert.match(schema, /SALES_CREDIT_NOTE/, "SALES_CREDIT_NOTE in SriDocumentSourceType verified in schema");
    });
  });

  describe("Credit note type labels", () => {
    it("SRI document status labels still cover full lifecycle", async () => {
      const { SRI_DOCUMENT_STATUS_LABELS } = await import("./sri");
      const expected = ["DRAFT", "READY_FOR_TESTING", "VALIDATION_ERROR", "SIGNED", "SENT", "AUTHORIZED", "REJECTED", "CANCELLED"];
      for (const status of expected) {
        assert.ok(SRI_DOCUMENT_STATUS_LABELS[status], `Missing label for ${status}`);
      }
    });
  });

  describe("Phase 4.1 emission tests still pass", () => {
    it("SOAP reception and authorization functions exist", async () => {
      const { sendSignedXmlToSri, parseSoapReceptionResponse, getSriReceptionUrl, getSriAuthorizationUrl } = await import("./sri-soap-client");
      assert.ok(typeof sendSignedXmlToSri === "function");
      assert.ok(typeof parseSoapReceptionResponse === "function");
      assert.ok(typeof getSriReceptionUrl === "function");
      assert.ok(typeof getSriAuthorizationUrl === "function");
    });

    it("submission processor and email delivery exist", async () => {
      const { processSubmissionJob, retryAuthorizationCheck } = await import("./sri-submission-processor");
      const { deliverAuthorizedDocumentByEmail, generateAndStoreRide } = await import("./sri-email-delivery");
      assert.ok(typeof processSubmissionJob === "function");
      assert.ok(typeof retryAuthorizationCheck === "function");
      assert.ok(typeof deliverAuthorizedDocumentByEmail === "function");
      assert.ok(typeof generateAndStoreRide === "function");
    });
  });
});
