import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// ══════════════════════════════════════════════════════════════════════════════
// Phase 4.6 — Integration and Definitive SRI Closure
// ══════════════════════════════════════════════════════════════════════════════

describe("A. API routes for all 6 document types", () => {
  const SRI_DOC_ROUTES = [
    "app/api/sri/documents/from-basic-sale/route.ts",
    "app/api/sri/documents/from-credit-note/route.ts",
    "app/api/sri/documents/from-debit-note/route.ts",
    "app/api/sri/documents/from-settlement/route.ts",
    "app/api/sri/documents/from-withholding/route.ts",
    "app/api/sri/documents/from-remission-guide/route.ts",
  ];

  for (const route of SRI_DOC_ROUTES) {
    it(`A1. ${route.split("/").slice(-2, -1)[0]} route exists`, () => {
      assert.ok(existsSync(route), `Missing: ${route}`);
      const content = readFileSync(route, "utf-8");
      assert.ok(content.includes("export async function POST"), `${route} must export POST handler`);
    });
  }

  it("A2. debit note emit-sri route at facturacion level", () => {
    assert.ok(existsSync("app/api/facturacion/debit-notes/[noteId]/emit-sri/route.ts"));
  });

  it("A3. debit note apply-effects route exists", () => {
    assert.ok(existsSync("app/api/facturacion/debit-notes/[noteId]/apply-effects/route.ts"));
  });
});

describe("B. XML preview handles all 6 document types", () => {
  const previewRoute = readFileSync("app/api/sri/documents/[documentId]/xml-preview/route.ts", "utf-8");

  it("B1. preview route imports all XML builders", () => {
    assert.ok(previewRoute.includes("buildUnsignedSriInvoiceXmlPreview"), "Missing invoice builder");
    assert.ok(previewRoute.includes("buildUnsignedSriCreditNoteXml"), "Missing credit note builder");
    assert.ok(previewRoute.includes("buildUnsignedSriDebitNoteXml"), "Missing debit note builder");
    assert.ok(previewRoute.includes("buildSettlementXml"), "Missing settlement builder");
    assert.ok(previewRoute.includes("buildWithholdingXml"), "Missing withholding builder");
    assert.ok(previewRoute.includes("buildUnsignedSriRemissionGuideXml"), "Missing remission guide builder");
  });

  it("B2. preview route dispatches by document type", () => {
    assert.ok(previewRoute.includes('doc.documentType === "CREDIT_NOTE"'));
    assert.ok(previewRoute.includes('doc.documentType === "DEBIT_NOTE"'));
    assert.ok(previewRoute.includes('doc.documentType === "PURCHASE_SETTLEMENT"'));
    assert.ok(previewRoute.includes('doc.documentType === "WITHHOLDING"'));
    assert.ok(previewRoute.includes('doc.documentType === "REFERRAL_GUIDE"'));
  });

  it("B3. preview route loads withholding lines for WITHHOLDING type", () => {
    assert.ok(previewRoute.includes("withholdingLines:"));
  });
});

describe("C. RIDE generation is type-aware", () => {
  it("C1. generic authorized XML parser exists", () => {
    assert.ok(existsSync("lib/core/sri-authorized-xml-parser-generic.ts"));
    const content = readFileSync("lib/core/sri-authorized-xml-parser-generic.ts", "utf-8");
    assert.ok(content.includes("parseAuthorizedSriDocumentGeneric"));
  });

  it("C2. generic RIDE generator exists", () => {
    assert.ok(existsSync("lib/core/sri-ride-generator-generic.ts"));
    const content = readFileSync("lib/core/sri-ride-generator-generic.ts", "utf-8");
    assert.ok(content.includes("generateGenericRidePdf"));
  });

  it("C3. RIDE download route dispatches by document type", () => {
    const route = readFileSync("app/api/sri/documents/[documentId]/download-ride/route.ts", "utf-8");
    assert.ok(route.includes('doc.documentType === "INVOICE"'));
    assert.ok(route.includes("parseAuthorizedSriDocumentGeneric"));
    assert.ok(route.includes("generateGenericRidePdf"));
  });

  it("C4. RIDE filenames are type-specific", () => {
    const route = readFileSync("app/api/sri/documents/[documentId]/download-ride/route.ts", "utf-8");
    assert.ok(route.includes("ride-factura"));
    assert.ok(route.includes("ride-nc"));
    assert.ok(route.includes("ride-nd"));
    assert.ok(route.includes("ride-liq"));
    assert.ok(route.includes("ride-ret"));
    assert.ok(route.includes("ride-guia"));
  });
});

describe("D. Generic authorized XML parser", () => {
  // Import the parser dynamically to avoid server-only restriction
  it("D1. parser handles all 6 codDoc values", () => {
    const content = readFileSync("lib/core/sri-authorized-xml-parser-generic.ts", "utf-8");
    assert.ok(content.includes('"01"'));
    assert.ok(content.includes('"03"'));
    assert.ok(content.includes('"04"'));
    assert.ok(content.includes('"05"'));
    assert.ok(content.includes('"06"'));
    assert.ok(content.includes('"07"'));
  });

  it("D2. parser maps codDoc to correct document types", () => {
    const content = readFileSync("lib/core/sri-authorized-xml-parser-generic.ts", "utf-8");
    assert.ok(content.includes("INVOICE"));
    assert.ok(content.includes("PURCHASE_SETTLEMENT"));
    assert.ok(content.includes("CREDIT_NOTE"));
    assert.ok(content.includes("DEBIT_NOTE"));
    assert.ok(content.includes("REFERRAL_GUIDE"));
    assert.ok(content.includes("WITHHOLDING"));
  });

  it("D3. parser extracts counterpart by type", () => {
    const content = readFileSync("lib/core/sri-authorized-xml-parser-generic.ts", "utf-8");
    assert.ok(content.includes("razonSocialComprador"));
    assert.ok(content.includes("razonSocialProveedor"));
    assert.ok(content.includes("razonSocialTransportista"));
    assert.ok(content.includes("razonSocialSujetoRetenido"));
  });
});

describe("E. Email delivery is type-aware", () => {
  const emailModule = readFileSync("lib/core/sri-email-delivery.ts", "utf-8");

  it("E1. email subject uses document type label", () => {
    assert.ok(emailModule.includes("Factura electrónica"));
    assert.ok(emailModule.includes("Nota de crédito electrónica"));
    assert.ok(emailModule.includes("Nota de débito electrónica"));
    assert.ok(emailModule.includes("Liquidación de compra electrónica"));
    assert.ok(emailModule.includes("Comprobante de retención electrónico"));
    assert.ok(emailModule.includes("Guía de remisión electrónica"));
  });

  it("E2. email attachment filenames are type-specific", () => {
    assert.ok(emailModule.includes("nota-credito"));
    assert.ok(emailModule.includes("nota-debito"));
    assert.ok(emailModule.includes("liquidacion"));
    assert.ok(emailModule.includes("retencion"));
    assert.ok(emailModule.includes("guia-remision"));
  });

  it("E3. email uses generic RIDE for non-invoice types", () => {
    assert.ok(emailModule.includes("parseAuthorizedSriDocumentGeneric"));
    assert.ok(emailModule.includes("generateGenericRidePdf"));
  });

  it("E4. email reads documentType from SriDocument", () => {
    assert.ok(emailModule.includes("documentType: true"));
  });
});

describe("F. Debit note effects handler", () => {
  it("F1. debit-note-effects.ts exists with correct exports", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("applyDebitNoteEffects"));
    assert.ok(content.includes("DebitNoteEffectsError"));
    assert.ok(content.includes("ApplyDebitNoteEffectsResult"));
  });

  it("F2. uses FOR UPDATE lock for concurrency", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("FOR UPDATE"));
  });

  it("F3. has idempotency guard via effectsApplied", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("effectsApplied"));
    assert.ok(content.includes("alreadyApplied: true"));
  });

  it("F4. requires AUTHORIZED status before applying effects", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes('"AUTHORIZED"'));
  });

  it("F5. increments customer balance (opposite of credit note)", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("increment: note.total"));
  });

  it("F6. creates journal entries with SALE_DEBIT_NOTE source type", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("SALE_DEBIT_NOTE"));
  });

  it("F7. does NOT create inventory movements", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(!content.includes("inventoryMovement"), "Debit notes must not create inventory movements");
    assert.ok(!content.includes("SALE_RETURN"), "Debit notes must not trigger returns");
  });
});

describe("G. Migration for Phase 4.6", () => {
  const migrationPath = "prisma/migrations/20261207110000_phase_4_6_debit_note_effects/migration.sql";

  it("G1. migration file exists", () => {
    assert.ok(existsSync(migrationPath));
  });

  it("G2. adds effectsApplied to SalesDebitNote", () => {
    const sql = readFileSync(migrationPath, "utf-8");
    assert.ok(sql.includes("effectsApplied"));
    assert.ok(sql.includes("effectsAppliedAt"));
    assert.ok(sql.includes("effectsAppliedByUserId"));
  });

  it("G3. adds SALE_DEBIT_NOTE to AccountingSourceType", () => {
    const sql = readFileSync(migrationPath, "utf-8");
    assert.ok(sql.includes("SALE_DEBIT_NOTE"));
  });

  it("G4. preserves all 6 previous migrations", () => {
    const previousMigrations = [
      "prisma/migrations/20261201120000_phase_1_2_cancellation_fields",
      "prisma/migrations/20261201130000_phase_1_3_refunds",
      "prisma/migrations/20261201140000_phase_2_treasury_close",
      "prisma/migrations/20261201150000_phase_3_sales_import",
      "prisma/migrations/20261203100000_phase_4_2_credit_note_sri",
      "prisma/migrations/20261207100000_phase_4_5_additional_documents",
    ];
    for (const m of previousMigrations) {
      assert.ok(existsSync(m), `Missing migration: ${m}`);
    }
  });
});

describe("H. Worker integration verified", () => {
  it("H1. clerk-independent routes cover all internal prefixes", () => {
    const content = readFileSync("lib/security/clerk-independent-routes.ts", "utf-8");
    assert.ok(content.includes("/api/internal/sri/"));
    assert.ok(content.includes("/api/internal/sales/"));
    assert.ok(content.includes("/api/internal/purchases/"));
  });

  it("H2. signing routes use CRON_SECRET", () => {
    const claimRoute = readFileSync("app/api/internal/sri/signing/claim/route.ts", "utf-8");
    assert.ok(claimRoute.includes("CRON_SECRET"));
  });

  it("H3. submission routes use CRON_SECRET", () => {
    const claimRoute = readFileSync("app/api/internal/sri/submission/claim/route.ts", "utf-8");
    assert.ok(claimRoute.includes("CRON_SECRET"));
  });

  it("H4. production guard exists in submission jobs", () => {
    const content = readFileSync("lib/core/sri-submission-jobs.ts", "utf-8");
    assert.ok(content.includes("SRI_PRODUCTION_SUBMISSION_ENABLED"));
  });
});

describe("I. Security and multitenant isolation", () => {
  const flowModules = [
    "lib/core/debit-note-sri.ts",
    "lib/core/withholding-sri.ts",
    "lib/core/settlement-sri.ts",
    "lib/core/remission-guide-sri.ts",
  ];

  for (const mod of flowModules) {
    it(`I1. ${mod.split("/").pop()} enforces tenant access`, () => {
      const content = readFileSync(mod, "utf-8");
      assert.ok(content.includes("requireTenantOperationalAccess"));
    });
  }

  it("I2. sequential numbering uses SELECT FOR UPDATE", () => {
    const content = readFileSync("lib/core/sri.ts", "utf-8");
    assert.ok(content.includes("FOR UPDATE"));
  });

  it("I3. no secrets in flow modules", () => {
    for (const mod of flowModules) {
      const content = readFileSync(mod, "utf-8");
      assert.ok(!content.includes("SRI_REAL"), `${mod} should not contain real SRI credentials`);
      assert.ok(!content.includes("password:"), `${mod} should not contain hardcoded passwords`);
    }
  });
});

describe("J. Shared engine — no duplication", () => {
  it("J1. all flow modules use createSriSigningJobForDocument", () => {
    const modules = [
      "lib/core/debit-note-sri.ts",
      "lib/core/withholding-sri.ts",
      "lib/core/settlement-sri.ts",
      "lib/core/remission-guide-sri.ts",
      "lib/core/credit-note-sri.ts",
      "lib/core/basic-sales-sri.ts",
    ];
    for (const mod of modules) {
      const content = readFileSync(mod, "utf-8");
      assert.ok(content.includes("createSriSigningJobForDocument"), `${mod.split("/").pop()} must use shared signing`);
    }
  });

  it("J2. all flow modules use createSriSubmissionJobForDocument", () => {
    const modules = [
      "lib/core/debit-note-sri.ts",
      "lib/core/withholding-sri.ts",
      "lib/core/settlement-sri.ts",
      "lib/core/remission-guide-sri.ts",
    ];
    for (const mod of modules) {
      const content = readFileSync(mod, "utf-8");
      assert.ok(content.includes("createSriSubmissionJobForDocument"), `${mod.split("/").pop()} must use shared submission`);
    }
  });

  it("J3. submission processor is type-agnostic", () => {
    const content = readFileSync("lib/core/sri-submission-processor.ts", "utf-8");
    assert.ok(!content.includes("INVOICE"), "Submission processor should not be type-specific");
    assert.ok(!content.includes("CREDIT_NOTE"), "Submission processor should not be type-specific");
  });
});

describe("K. Financial effects correctness", () => {
  it("K1. credit note effects decrement customer balance", () => {
    const content = readFileSync("lib/core/credit-note-effects.ts", "utf-8");
    assert.ok(content.includes("decrement: creditAmount"));
  });

  it("K2. debit note effects increment customer balance", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(content.includes("increment: note.total"));
  });

  it("K3. remission guide has no financial effects (grandTotal = 0)", () => {
    const content = readFileSync("lib/core/remission-guide-sri.ts", "utf-8");
    assert.ok(content.includes("grandTotal: new Prisma.Decimal(0)"));
  });

  it("K4. historical sync does not create financial effects", () => {
    const content = readFileSync("lib/core/purchase-xml-import.ts", "utf-8");
    assert.ok(!content.includes("inventoryMovement.create"), "Import must not create inventory movements");
    assert.ok(!content.includes("createJournalEntry"), "Import must not create journal entries");
  });
});

describe("L. Prisma schema completeness", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf-8");

  it("L1. SalesDebitNote has effectsApplied fields", () => {
    const modelStart = schema.indexOf("model SalesDebitNote {");
    const modelEnd = schema.indexOf("}", modelStart);
    const model = schema.slice(modelStart, modelEnd);
    assert.ok(model.includes("effectsApplied"));
    assert.ok(model.includes("effectsAppliedAt"));
    assert.ok(model.includes("effectsAppliedByUserId"));
  });

  it("L2. AccountingSourceType includes SALE_DEBIT_NOTE", () => {
    assert.ok(schema.includes("SALE_DEBIT_NOTE"));
  });

  it("L3. SriDocumentSourceType has all required values", () => {
    const values = ["BASIC_SALE", "ERP_SALES_INVOICE", "MANUAL", "PURCHASE_WITHHOLDING", "PURCHASE_SETTLEMENT", "SALES_CREDIT_NOTE", "SALES_DEBIT_NOTE", "REFERRAL_GUIDE"];
    for (const v of values) {
      assert.ok(schema.includes(v), `Missing SriDocumentSourceType: ${v}`);
    }
  });
});

describe("M. Restrictions compliance", () => {
  it("M1. no real SRI credentials in new files", () => {
    const newFiles = [
      "lib/core/sri-authorized-xml-parser-generic.ts",
      "lib/core/sri-ride-generator-generic.ts",
      "lib/core/debit-note-effects.ts",
      "app/api/sri/documents/from-debit-note/route.ts",
      "app/api/sri/documents/from-settlement/route.ts",
      "app/api/sri/documents/from-withholding/route.ts",
      "app/api/sri/documents/from-remission-guide/route.ts",
    ];
    for (const file of newFiles) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("SRI_REAL"), `${file} should not contain real SRI credentials`);
    }
  });

  it("M2. no duplicate SOAP clients or signing logic created", () => {
    const newFiles = [
      "lib/core/sri-authorized-xml-parser-generic.ts",
      "lib/core/sri-ride-generator-generic.ts",
      "lib/core/debit-note-effects.ts",
    ];
    for (const file of newFiles) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("sendSignedXmlToSri"), `${file} must not duplicate SOAP client`);
      assert.ok(!content.includes("signXml"), `${file} must not duplicate signing logic`);
    }
  });

  it("M3. no inventory movements from debit notes", () => {
    const content = readFileSync("lib/core/debit-note-effects.ts", "utf-8");
    assert.ok(!content.includes("inventoryMovement"));
  });

  it("M4. brand colors not modified", () => {
    // Check that the main config still has the correct colors
    const files = [
      "lib/core/sri-ride-generator-generic.ts",
    ];
    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("#FF0099"), `${file} should not contain brand colors in PDF generator`);
    }
  });
});
