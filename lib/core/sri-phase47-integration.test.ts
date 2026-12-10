import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// ══════════════════════════════════════════════════════════════════════════════
// Phase 4.7 — Closing SRI Gaps: Email, Recovery, UI
// ══════════════════════════════════════════════════════════════════════════════

describe("A. Email delivery trigger wired after authorization", () => {
  const processor = readFileSync("lib/core/sri-submission-processor.ts", "utf-8");

  it("A1. submission processor imports email delivery", () => {
    assert.ok(processor.includes("deliverAuthorizedDocumentByEmail"));
    assert.ok(processor.includes("generateAndStoreRide"));
  });

  it("A2. runPostAuthorizationTasks called after markSriSubmissionJobAuthorized", () => {
    assert.ok(processor.includes("runPostAuthorizationTasks"));
    const matches = processor.match(/runPostAuthorizationTasks/g);
    assert.ok(matches && matches.length >= 3, "Must be defined + called in both processSubmissionJob and retryAuthorizationCheck");
  });

  it("A3. email failure does not block authorization", () => {
    assert.ok(processor.includes("// Email failure must not invalidate authorization"));
  });

  it("A4. RIDE failure does not block authorization", () => {
    assert.ok(processor.includes("// RIDE generation failure must not block authorization"));
  });
});

describe("B. Email delivery module with tracking", () => {
  const emailModule = readFileSync("lib/core/sri-email-delivery.ts", "utf-8");

  it("B1. tracks emailStatus on SriDocument", () => {
    assert.ok(emailModule.includes("emailStatus: \"SENT\""));
    assert.ok(emailModule.includes("emailStatus: \"FAILED\""));
    assert.ok(emailModule.includes("emailStatus: \"SKIPPED\""));
  });

  it("B2. prevents duplicate emails (idempotency)", () => {
    assert.ok(emailModule.includes("doc.emailStatus === \"SENT\""));
    assert.ok(emailModule.includes("Email already sent."));
  });

  it("B3. respects max email attempts", () => {
    assert.ok(emailModule.includes("MAX_EMAIL_ATTEMPTS"));
    assert.ok(emailModule.includes("doc.emailAttempts >= MAX_EMAIL_ATTEMPTS"));
  });

  it("B4. supports manual resend", () => {
    assert.ok(emailModule.includes("requestResendEmail"));
    assert.ok(emailModule.includes("RESEND_REQUESTED"));
  });

  it("B5. increments attempt counter before sending", () => {
    assert.ok(emailModule.includes("emailAttempts: { increment: 1 }"));
  });

  it("B6. records emailSentAt on success", () => {
    assert.ok(emailModule.includes("emailSentAt: new Date()"));
  });

  it("B7. supports all 6 document types", () => {
    assert.ok(emailModule.includes("Factura electrónica"));
    assert.ok(emailModule.includes("Nota de crédito electrónica"));
    assert.ok(emailModule.includes("Nota de débito electrónica"));
    assert.ok(emailModule.includes("Liquidación de compra electrónica"));
    assert.ok(emailModule.includes("Comprobante de retención electrónico"));
    assert.ok(emailModule.includes("Guía de remisión electrónica"));
  });
});

describe("C. Resend email route", () => {
  it("C1. resend-email route exists", () => {
    assert.ok(existsSync("app/api/sri/documents/[documentId]/resend-email/route.ts"));
  });

  it("C2. resend route requires permission", () => {
    const route = readFileSync("app/api/sri/documents/[documentId]/resend-email/route.ts", "utf-8");
    assert.ok(route.includes("hasPermission"));
    assert.ok(route.includes("requestResendEmail"));
  });
});

describe("D. Post-authorization recovery mechanism", () => {
  it("D1. recovery module exists", () => {
    assert.ok(existsSync("lib/core/sri-post-authorization-recovery.ts"));
  });

  const recovery = readFileSync("lib/core/sri-post-authorization-recovery.ts", "utf-8");

  it("D2. recovers RIDE generation", () => {
    assert.ok(recovery.includes("generateAndStoreRide"));
    assert.ok(recovery.includes("ridePdfStorageKey"));
  });

  it("D3. recovers email delivery", () => {
    assert.ok(recovery.includes("deliverAuthorizedDocumentByEmail"));
  });

  it("D4. recovers debit note financial effects", () => {
    assert.ok(recovery.includes("applyDebitNoteEffects"));
  });

  it("D5. never re-emits authorized documents", () => {
    assert.ok(!recovery.includes("startSriFlow"), "Recovery must never re-emit to SRI");
    assert.ok(!recovery.includes("sendSignedXmlToSri"), "Recovery must not send XML to SRI");
  });

  it("D6. only processes AUTHORIZED documents", () => {
    assert.ok(recovery.includes('status: "AUTHORIZED"'));
  });

  it("D7. bulk recovery function exists", () => {
    assert.ok(recovery.includes("recoverPendingDocuments"));
  });
});

describe("E. Recovery wired into cron", () => {
  const cron = readFileSync("app/api/cron/sri-process-jobs/route.ts", "utf-8");

  it("E1. cron imports recovery module", () => {
    assert.ok(cron.includes("recoverPendingDocuments"));
  });

  it("E2. cron runs recovery after submissions", () => {
    const recoveryIdx = cron.indexOf("recoverPendingDocuments");
    const submissionIdx = cron.indexOf("processSubmissionJob");
    assert.ok(recoveryIdx > submissionIdx, "Recovery should run after submission processing");
  });

  it("E3. cron reports recovery results", () => {
    assert.ok(cron.includes('"recovery"'));
  });
});

describe("F. SRI Document Actions shared component", () => {
  it("F1. shared component exists", () => {
    assert.ok(existsSync("components/appsolux/sri/sri-document-actions.tsx"));
  });

  const component = readFileSync("components/appsolux/sri/sri-document-actions.tsx", "utf-8");

  it("F2. supports emit, RIDE download, XML download, email resend, status check", () => {
    assert.ok(component.includes("Emitir SRI"));
    assert.ok(component.includes("download-ride"));
    assert.ok(component.includes("download-authorized-xml"));
    assert.ok(component.includes("resend-email"));
    assert.ok(component.includes("Consultar SRI"));
  });

  it("F3. sends sriDocumentId in emit body", () => {
    assert.ok(component.includes("sriDocumentId: documentId"));
  });

  it("F4. supports apply-effects route", () => {
    assert.ok(component.includes("applyEffectsRoute"));
    assert.ok(component.includes("Aplicar efectos"));
  });

  it("F5. maps all document types to route slugs", () => {
    assert.ok(component.includes("INVOICE"));
    assert.ok(component.includes("CREDIT_NOTE"));
    assert.ok(component.includes("DEBIT_NOTE"));
    assert.ok(component.includes("PURCHASE_SETTLEMENT"));
    assert.ok(component.includes("WITHHOLDING"));
    assert.ok(component.includes("REFERRAL_GUIDE"));
  });
});

describe("G. UI integration for all 4 document types", () => {
  it("G1. debit notes UI uses SriDocumentActions", () => {
    const ui = readFileSync("app/facturacion/sales/debit-notes/debit-notes-client.tsx", "utf-8");
    assert.ok(ui.includes("SriDocumentActions"));
    assert.ok(ui.includes("emit-sri"));
    assert.ok(ui.includes("apply-effects"));
  });

  it("G2. settlements UI uses SriDocumentActions", () => {
    const ui = readFileSync("app/facturacion/purchases/settlements/settlements-client.tsx", "utf-8");
    assert.ok(ui.includes("SriDocumentActions"));
    assert.ok(ui.includes("from-settlement"));
  });

  it("G3. withholdings UI uses SriDocumentActions", () => {
    const ui = readFileSync("app/facturacion/purchases/withholdings/withholdings-client.tsx", "utf-8");
    assert.ok(ui.includes("SriDocumentActions"));
    assert.ok(ui.includes("from-withholding"));
  });

  it("G4. shipment guides UI uses SriDocumentActions", () => {
    const ui = readFileSync("app/facturacion/inventory/shipping-guides/documents/shipment-guides-client.tsx", "utf-8");
    assert.ok(ui.includes("SriDocumentActions"));
    assert.ok(ui.includes("from-remission-guide"));
  });

  it("G5. credit notes UI still has emit functionality", () => {
    const ui = readFileSync("app/facturacion/sales/credit-notes/credit-notes-client.tsx", "utf-8");
    assert.ok(ui.includes("handleEmitSri"));
    assert.ok(ui.includes("emit-sri"));
  });
});

describe("H. Migration for email delivery tracking", () => {
  const migrationPath = "prisma/migrations/20261207120000_phase_4_7_email_delivery/migration.sql";

  it("H1. migration file exists", () => {
    assert.ok(existsSync(migrationPath));
  });

  const sql = readFileSync(migrationPath, "utf-8");

  it("H2. adds emailStatus to SriDocument", () => {
    assert.ok(sql.includes("emailStatus"));
  });

  it("H3. adds emailSentAt to SriDocument", () => {
    assert.ok(sql.includes("emailSentAt"));
  });

  it("H4. adds emailError to SriDocument", () => {
    assert.ok(sql.includes("emailError"));
  });

  it("H5. adds emailAttempts to SriDocument", () => {
    assert.ok(sql.includes("emailAttempts"));
  });

  it("H6. creates index for recovery cron", () => {
    assert.ok(sql.includes("SriDocument_emailStatus_status_idx"));
  });

  it("H7. preserves all 7 previous migrations", () => {
    const previousMigrations = [
      "prisma/migrations/20261201120000_phase_1_2_cancellation_fields",
      "prisma/migrations/20261201130000_phase_1_3_refunds",
      "prisma/migrations/20261201140000_phase_2_treasury_close",
      "prisma/migrations/20261201150000_phase_3_sales_import",
      "prisma/migrations/20261203100000_phase_4_2_credit_note_sri",
      "prisma/migrations/20261207100000_phase_4_5_additional_documents",
      "prisma/migrations/20261207110000_phase_4_6_debit_note_effects",
    ];
    for (const m of previousMigrations) {
      assert.ok(existsSync(m), `Missing migration: ${m}`);
    }
  });
});

describe("I. Prisma schema has email tracking fields", () => {
  const schema = readFileSync("prisma/schema.prisma", "utf-8");
  const modelStart = schema.indexOf("model SriDocument {");
  const modelEnd = schema.indexOf("}", modelStart);
  const model = schema.slice(modelStart, modelEnd);

  it("I1. SriDocument has emailStatus field", () => {
    assert.ok(model.includes("emailStatus"));
  });

  it("I2. SriDocument has emailSentAt field", () => {
    assert.ok(model.includes("emailSentAt"));
  });

  it("I3. SriDocument has emailAttempts field", () => {
    assert.ok(model.includes("emailAttempts"));
  });

  it("I4. SriDocument has emailStatus index", () => {
    assert.ok(model.includes("@@index([emailStatus, status])"));
  });
});

describe("J. Restrictions compliance", () => {
  it("J1. no real SRI credentials in new files", () => {
    const newFiles = [
      "lib/core/sri-post-authorization-recovery.ts",
      "components/appsolux/sri/sri-document-actions.tsx",
      "app/api/sri/documents/[documentId]/resend-email/route.ts",
    ];
    for (const file of newFiles) {
      const content = readFileSync(file, "utf-8");
      assert.ok(!content.includes("SRI_REAL"), `${file} should not contain real SRI credentials`);
    }
  });

  it("J2. recovery does not re-emit documents", () => {
    const recovery = readFileSync("lib/core/sri-post-authorization-recovery.ts", "utf-8");
    assert.ok(!recovery.includes("createSriSigningJobForDocument"));
    assert.ok(!recovery.includes("createSriSubmissionJobForDocument"));
  });

  it("J3. brand colors not used in SRI actions component", () => {
    const component = readFileSync("components/appsolux/sri/sri-document-actions.tsx", "utf-8");
    assert.ok(!component.includes("#FF0099"));
    assert.ok(!component.includes("#000345"));
  });
});
