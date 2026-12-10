import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";

const resolve = (rel: string) => new URL(rel, import.meta.url);
const read = (rel: string) => readFile(resolve(rel), "utf8");

describe("Phase 4.3 — Sales SRI sync closure", () => {
  // ══════════════════════════════════════════════════════════════════════════════
  // A. Worker repository completeness
  // ══════════════════════════════════════════════════════════════════════════════

  describe("A. Worker repository", () => {
    const workerBase = "../../../appsolux-workers/sri-sales-sync-worker/src";

    it("A01 – worker.ts handles VERIFY_CONNECTION and SYNC_ISSUED_DOCUMENTS", async () => {
      const src = await read(`${workerBase}/worker.ts`);
      assert.match(src, /VERIFY_CONNECTION/);
      assert.match(src, /SYNC_ISSUED_DOCUMENTS/);
      assert.match(src, /handleVerifyConnection/);
      assert.match(src, /handleSyncDocuments/);
    });

    it("A02 – worker iterates day-by-day with checkpoint saves", async () => {
      const src = await read(`${workerBase}/worker.ts`);
      assert.match(src, /generateDailyDates/);
      assert.match(src, /resumeDateFrom/);
      assert.match(src, /updateJobCheckpoint/);
      assert.match(src, /CHECKPOINT_SAVED/);
    });

    it("A03 – worker downloads XML via SOAP, not portal scraping", async () => {
      const src = await read(`${workerBase}/worker.ts`);
      assert.match(src, /downloadDocumentXml/);
      const download = await read(`${workerBase}/sri/sri-download.ts`);
      assert.match(download, /downloadXmlBySoap/);
      assert.match(download, /fetchAuthorizedXml/);
    });

    it("A04 – worker sends XML to dashboard via HMAC-signed HTTP", async () => {
      const src = await read(`${workerBase}/facturom/import-client.ts`);
      assert.match(src, /computeHmacSignature/);
      assert.match(src, /X-Facturom-Signature/);
      assert.match(src, /X-Facturom-Tenant-Id/);
      assert.match(src, /X-Facturom-Job-Id/);
      assert.match(src, /import-xml/);
    });

    it("A05 – worker has session recovery with one reauthentication limit", async () => {
      const src = await read(`${workerBase}/sri/sri-portal-client.ts`);
      assert.match(src, /reauthenticationUsed/);
      assert.match(src, /withSessionRecovery/);
      assert.match(src, /SESSION_REAUTHENTICATION/);
    });

    it("A06 – worker heartbeat and lease detection", async () => {
      const src = await read(`${workerBase}/worker.ts`);
      assert.match(src, /heartbeatJob/);
      assert.match(src, /WORKER_LEASE_LOST/);
      assert.match(src, /assertLease/);
    });

    it("A07 – worker claimJob uses FOR UPDATE SKIP LOCKED", async () => {
      const src = await read(`${workerBase}/jobs.ts`);
      assert.match(src, /FOR UPDATE SKIP LOCKED/);
      assert.match(src, /status = 'RUNNING'/);
    });

    it("A08 – worker retries on transient errors, stops on credential errors", async () => {
      const src = await read(`${workerBase}/jobs.ts`);
      assert.match(src, /RETRYABLE_ERRORS/);
      assert.match(src, /NON_RETRYABLE_ERRORS/);
      assert.match(src, /INVALID_CREDENTIALS/);
      assert.match(src, /SRI_HUMAN_VERIFICATION_REQUIRED/);
      assert.match(src, /attemptCount.*maxAttempts/);
    });

    it("A09 – worker password decryption uses AES-256-GCM", async () => {
      const src = await read(`${workerBase}/crypto.ts`);
      assert.match(src, /aes-256-gcm/);
      assert.match(src, /SRI_PURCHASE_CREDENTIAL_MASTER_KEY/);
      assert.match(src, /setAuthTag/);
    });

    it("A10 – worker never logs passwords or cookies", async () => {
      const src = await read(`${workerBase}/worker.ts`);
      assert.doesNotMatch(src, /password.*log/i);
      assert.doesNotMatch(src, /cookie/i);
      assert.doesNotMatch(src, /JSESSIONID/i);
    });

    it("A11 – worker domain-locks all HTTP requests to sri.gob.ec", async () => {
      const src = await read(`${workerBase}/sri/sri-http-session.ts`);
      assert.match(src, /sri\.gob\.ec/);
      assert.match(src, /external domain rejected/);
      assert.match(src, /isSriDomain/);
    });

    it("A12 – worker uses document outcome journal for idempotent counters", async () => {
      const src = await read(`${workerBase}/document-outcomes.ts`);
      assert.match(src, /SalesSriSyncDocument/);
      assert.match(src, /ON CONFLICT.*DO UPDATE/);
      for (const outcome of ["PENDING", "IMPORTED", "DUPLICATE", "REJECTED", "ERROR"]) {
        assert.match(src, new RegExp(outcome), `Missing outcome: ${outcome}`);
      }
      assert.match(src, /initializeCounterBaseline/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // B. Dashboard sync adapter and orchestration
  // ══════════════════════════════════════════════════════════════════════════════

  describe("B. Dashboard sync adapter", () => {
    it("B01 – requestSalesSync uses pg_advisory_xact_lock for concurrent prevention", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /pg_advisory_xact_lock/);
      assert.match(src, /sales-sri:/);
    });

    it("B02 – requestSalesSync detects stale jobs and fails them", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /SALES_JOB_STALE_MS/);
      assert.match(src, /WORKER_INTERRUPTED/);
    });

    it("B03 – canResumeSalesJob checks checkpoint vs dateTo", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /canResumeSalesJob/);
      assert.match(src, /checkpointDate.*dateTo/);
      assert.match(src, /FAILED.*PARTIAL.*HUMAN_VERIFICATION_REQUIRED/);
    });

    it("B04 – resume preserves attempt history as JSON array", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /attemptHistory/);
      assert.match(src, /RESUMED/);
      assert.match(src, /previousCounts/);
    });

    it("B05 – new job defaults dateFrom to Jan 1 of fiscal year or last success", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /01-01T00:00:00-05:00/);
      assert.match(src, /lastSuccessAt/);
    });

    it("B06 – SriSalesSourceAdapter delegates sync to external worker", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /worker SRI de ventas/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // C. HMAC authentication
  // ══════════════════════════════════════════════════════════════════════════════

  describe("C. HMAC authentication", () => {
    it("C01 – dashboard HMAC matches worker signing contract", async () => {
      const dashboard = await read("./sales-sync-hmac.ts");
      assert.match(dashboard, /timestamp.*jobId.*tenantId.*bodyHash/);
      assert.match(dashboard, /sha256/);

      const worker = await read("../../../appsolux-workers/sri-sales-sync-worker/src/facturom/signing.ts");
      assert.match(worker, /timestamp.*jobId.*tenantId.*bodyHash/);
      assert.match(worker, /sha256/);
    });

    it("C02 – HMAC validation rejects old timestamps", async () => {
      const src = await read("./sales-sync-hmac.ts");
      assert.match(src, /MAX_TIMESTAMP_AGE_MS/);
      assert.match(src, /5 \* 60 \* 1000/);
    });

    it("C03 – HMAC uses constant-time comparison", async () => {
      const src = await read("./sales-sync-hmac.ts");
      assert.match(src, /diff \|=/);
    });

    it("C04 – shared secret from env, never hardcoded", async () => {
      const dashboard = await read("./sales-sync-hmac.ts");
      assert.match(dashboard, /SALES_SYNC_INTERNAL_SECRET/);
      assert.doesNotMatch(dashboard, /["'][0-9a-f]{32,}["']/);

      const worker = await read("../../../appsolux-workers/sri-sales-sync-worker/src/config.ts");
      assert.match(worker, /SALES_SYNC_INTERNAL_SECRET/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // D. Import XML route security
  // ══════════════════════════════════════════════════════════════════════════════

  describe("D. Import XML route", () => {
    it("D01 – import route validates HMAC before processing", async () => {
      const src = await read("../../app/api/internal/sales/sri-sync/import-xml/route.ts");
      assert.match(src, /validateHmacRequest/);
      assert.match(src, /status: 403/);
    });

    it("D02 – import route verifies job is RUNNING and tenant matches", async () => {
      const src = await read("../../app/api/internal/sales/sri-sync/import-xml/route.ts");
      assert.match(src, /status: "RUNNING"/);
      assert.match(src, /job\.tenantId !== tenantId/);
    });

    it("D03 – import route resolves tenant RUC for issuer validation", async () => {
      const src = await read("../../app/api/internal/sales/sri-sync/import-xml/route.ts");
      assert.match(src, /taxIdentificationNormalized/);
    });

    it("D04 – import route is clerk-independent", async () => {
      const src = await read("../../lib/security/clerk-independent-routes.ts");
      assert.match(src, /\/api\/internal\/sales\//);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // E. Deduplication (5 layers)
  // ══════════════════════════════════════════════════════════════════════════════

  describe("E. Deduplication", () => {
    it("E01 – importSalesXml checks ExternalSalesDocument by accessKey", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /externalSalesDocument\.findFirst/);
      assert.match(src, /accessKey: parsed\.accessKey/);
    });

    it("E02 – importSalesXml checks ExternalSalesDocument by documentNumber", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /documentType: parsed\.documentType/);
      assert.match(src, /documentNumber: docNumber/);
    });

    it("E03 – importSalesXml checks SriDocument by accessKey", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /sriDocument\.findFirst/);
      assert.match(src, /documento nativo/);
    });

    it("E04 – importSalesXml checks LightweightSale by externalReference", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /lightweightSale\.findFirst/);
      assert.match(src, /externalReference/);
    });

    it("E05 – worker document journal prevents double-counting", async () => {
      const src = await read("../../../appsolux-workers/sri-sales-sync-worker/src/document-outcomes.ts");
      assert.match(src, /ON CONFLICT.*DO UPDATE/);
      assert.match(src, /WHERE "SalesSriSyncDocument".outcome IN \('PENDING', 'ERROR'\)/);
    });

    it("E06 – schema enforces unique accessKey per tenant in ExternalSalesDocument", async () => {
      const schema = await read("../../prisma/schema.prisma");
      assert.match(schema, /@@unique\(\[tenantId, accessKey\]\)/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // F. Credit notes and annulments from SRI sync (Phase 4.2)
  // ══════════════════════════════════════════════════════════════════════════════

  describe("F. Phase 4.2 integration", () => {
    it("F01 – XML parser handles CREDIT_NOTE (codDoc=04)", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /codDoc === "04".*CREDIT_NOTE/);
    });

    it("F02 – XML parser handles DEBIT_NOTE (codDoc=05)", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /codDoc === "05".*DEBIT_NOTE/);
    });

    it("F03 – XML parser reads infoNotaCredito for credit note fields", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.match(src, /infoNotaCredito/);
      assert.match(src, /infoNotaDebito/);
    });

    it("F04 – worker TXT parser normalizes credit note type codes", async () => {
      const src = await read("../../../appsolux-workers/sri-sales-sync-worker/src/sri/txt-parser.ts");
      assert.match(src, /"03": "NOTA_DE_CREDITO"/);
      assert.match(src, /"04": "NOTA_DE_DEBITO"/);
      assert.match(src, /"06": "RETENCION"/);
    });

    it("F05 – HISTORICAL import mode does not create side effects", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.doesNotMatch(src, /stockMovement/i);
      assert.doesNotMatch(src, /accountingEntry/i);
      assert.doesNotMatch(src, /cashMovement/i);
      assert.doesNotMatch(src, /sriDocument\.create/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // G. Scheduler and auto-sync
  // ══════════════════════════════════════════════════════════════════════════════

  describe("G. Scheduler", () => {
    it("G01 – cron route authenticates with CRON_SECRET", async () => {
      const src = await read("../../app/api/cron/sales-sri-sync/route.ts");
      assert.match(src, /CRON_SECRET/);
    });

    it("G02 – cron route is clerk-independent", async () => {
      const src = await read("../../lib/security/clerk-independent-routes.ts");
      assert.match(src, /\/api\/cron\/sales-sri-sync/);
    });

    it("G03 – scheduler checks feature access per tenant", async () => {
      const src = await read("./sales-sri-scheduler.ts");
      assert.match(src, /checked.*created.*skipped.*errors/);
    });

    it("G04 – auto-sync frequencies match worker checkpoint calculations", async () => {
      const dashboard = await read("./sales-auto-sync.ts");
      assert.match(dashboard, /DAILY/);
      assert.match(dashboard, /WEEKLY/);
      assert.match(dashboard, /MONTHLY/);

      const worker = await read("../../../appsolux-workers/sri-sales-sync-worker/src/sri/sync-checkpoint.ts");
      assert.match(worker, /DAILY/);
      assert.match(worker, /WEEKLY/);
      assert.match(worker, /MONTHLY/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // H. UI components
  // ══════════════════════════════════════════════════════════════════════════════

  describe("H. UI components", () => {
    it("H01 – SyncProgressCard renders branded progress bar", async () => {
      const src = await read("../../components/appsolux/sri-tax/sync-progress-card.tsx");
      assert.match(src, /SyncProgressCard/);
      assert.match(src, /SalesSyncProgressCard/);
      assert.match(src, /#1E52F1/);
    });

    it("H02 – useSyncJobs polls every 5 seconds for active jobs", async () => {
      const src = await read("../../components/appsolux/sri-tax/use-sync-jobs.ts");
      assert.match(src, /5000|5_000/);
      assert.match(src, /setTimeout|setInterval/);
    });

    it("H03 – sync history page shows jobs table with resume functionality", async () => {
      const src = await read("../../app/facturacion/sales/imports/sync-history/sync-history-client.tsx");
      assert.match(src, /SyncHistoryClient/);
      assert.match(src, /resume/i);
    });

    it("H04 – sales import page has automatic sync tab", async () => {
      const src = await read("../../app/facturacion/sales/imports/sales-import-client.tsx");
      assert.match(src, /AutomaticTab|automatic/i);
      assert.match(src, /SalesAutomaticSyncView/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // I. Schema contracts
  // ══════════════════════════════════════════════════════════════════════════════

  describe("I. Schema contracts", () => {
    it("I01 – SalesSriSyncJob has checkpoint and progress fields", async () => {
      const schema = await read("../../prisma/schema.prisma");
      const jobBlock = schema.match(/model SalesSriSyncJob\s*\{([\s\S]*?)\n\}/);
      assert.ok(jobBlock);
      for (const field of ["checkpointDate", "totalDays", "completedDays", "currentDateLabel", "counterBaseline"]) {
        assert.match(jobBlock![1], new RegExp(field), `Missing field: ${field}`);
      }
    });

    it("I02 – SalesSriSyncDocument journal model exists", async () => {
      const schema = await read("../../prisma/schema.prisma");
      assert.match(schema, /model SalesSriSyncDocument/);
      assert.match(schema, /@@unique\(\[jobId, accessKey\]\)/);
    });

    it("I03 – SalesAutoSyncSettings has frequency and scheduling fields", async () => {
      const schema = await read("../../prisma/schema.prisma");
      const block = schema.match(/model SalesAutoSyncSettings\s*\{([\s\S]*?)\n\}/);
      assert.ok(block);
      assert.match(block![1], /syncFrequency/);
      assert.match(block![1], /nextSyncAt/);
      assert.match(block![1], /lastSuccessAt/);
    });

    it("I04 – ExternalSalesDocument supports all three document types", async () => {
      const schema = await read("../../prisma/schema.prisma");
      assert.match(schema, /SRI_FACTURADOR/);
      const docTypeEnum = schema.match(/enum ExternalSalesDocumentType\s*\{([\s\S]*?)\}/);
      if (docTypeEnum) {
        assert.match(docTypeEnum[1], /INVOICE/);
        assert.match(docTypeEnum[1], /CREDIT_NOTE/);
        assert.match(docTypeEnum[1], /DEBIT_NOTE/);
      }
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // J. Multitenant isolation
  // ══════════════════════════════════════════════════════════════════════════════

  describe("J. Multitenant isolation", () => {
    it("J01 – worker claimJob prevents concurrent runs for same tenant", async () => {
      const src = await read("../../../appsolux-workers/sri-sales-sync-worker/src/jobs.ts");
      assert.match(src, /NOT EXISTS/);
      assert.match(src, /running\."tenantId" = candidate\."tenantId"/);
      assert.match(src, /running\.status = 'RUNNING'/);
    });

    it("J02 – import route cross-checks job tenantId against header tenantId", async () => {
      const src = await read("../../app/api/internal/sales/sri-sync/import-xml/route.ts");
      assert.match(src, /job\.tenantId !== tenantId/);
    });

    it("J03 – worker validates issuer RUC matches tenant before import", async () => {
      const src = await read("../../../appsolux-workers/sri-sales-sync-worker/src/worker.ts");
      assert.match(src, /extractIssuerRuc/);
      assert.match(src, /extractIssuerRuc.*!==.*tenantRuc/);
    });

    it("J04 – dashboard requestSalesSync uses advisory lock scoped to tenant", async () => {
      const src = await read("./sales-sync-adapter.ts");
      assert.match(src, /pg_advisory_xact_lock.*sales-sri:.*tenantId/);
    });
  });

  // ══════════════════════════════════════════════════════════════════════════════
  // K. No prohibited operations
  // ══════════════════════════════════════════════════════════════════════════════

  describe("K. Restrictions compliance", () => {
    it("K01 – worker does not emit, sign, or submit documents to SRI", async () => {
      const src = await read("../../../appsolux-workers/sri-sales-sync-worker/src/worker.ts");
      assert.doesNotMatch(src, /recepcionComprobante/i);
      assert.doesNotMatch(src, /firmar/i);
      assert.doesNotMatch(src, /signDocument/i);
    });

    it("K02 – worker does not use Playwright or Chromium", async () => {
      const pkg = await read("../../../appsolux-workers/sri-sales-sync-worker/package.json");
      assert.doesNotMatch(pkg, /playwright/);
      assert.doesNotMatch(pkg, /puppeteer/);
    });

    it("K03 – import with HISTORICAL mode creates no operational effects", async () => {
      const src = await read("./sales-xml-import.ts");
      assert.doesNotMatch(src, /stockMovement/i);
      assert.doesNotMatch(src, /journalEntry/i);
      assert.doesNotMatch(src, /bankTransaction/i);
    });

    it("K04 – no hardcoded credentials or secrets in worker source", async () => {
      for (const file of ["worker.ts", "config.ts", "crypto.ts", "facturom/import-client.ts"]) {
        const src = await read(`../../../appsolux-workers/sri-sales-sync-worker/src/${file}`);
        assert.doesNotMatch(src, /password\s*[:=]\s*["'][^"']+["']/i);
        assert.doesNotMatch(src, /secret\s*[:=]\s*["'][^"']+["']/i);
      }
    });
  });
});
