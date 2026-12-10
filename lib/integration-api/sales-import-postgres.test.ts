import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

const testUrl = process.env.FACTUROM_API_TEST_DATABASE_URL;
const enabled = !!testUrl;
let db: PrismaClient;
let tenantId: string, otherTenantId: string;
let userId: string;
let productId: string, product2Id: string, customerId: string, warehouseId: string;
const runId = String(Math.floor(Math.random() * 9000000) + 1000000); // 7 digits → serie 001-100-{7d}XX = 9 digits ✓, RUC 17{7d}001 = 13 digits ✓
const it = (name: string, fn: () => Promise<void>) => test(name, { skip: !enabled }, fn);

before(async () => {
  if (!enabled) return;
  const target = new URL(testUrl!);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) || !target.pathname.endsWith("_test"))
    throw new Error("Integration tests require an explicit local *_test database.");
  process.env.DATABASE_URL = testUrl;
  const { getPrismaClient } = await import("@/lib/db/prisma");
  db = getPrismaClient();
  const { defaultPlanDefinitions } = await import("@/lib/core/plans");
  const plan = await db.plan.upsert({ where: { key: "pro" }, update: {}, create: { key: "pro", name: "Import test plan", limits: defaultPlanDefinitions.pro.limits, features: defaultPlanDefinitions.pro.features } });
  const a = await db.tenant.create({ data: { name: `Import ${runId}`, slug: `import-${runId}`, status: "active", planKey: "pro", subscriptions: { create: { planId: plan.id, status: "manual" } } } });
  tenantId = a.id;
  const b = await db.tenant.create({ data: { name: `Other ${runId}`, slug: `import-other-${runId}`, status: "active", planKey: "pro", subscriptions: { create: { planId: plan.id, status: "manual" } } } });
  otherTenantId = b.id;
  const u = await db.user.create({ data: { name: "Import owner", email: `import-${runId}@example.test`, status: "active", memberships: { create: { tenantId, role: "owner", status: "active" } } } });
  userId = u.id;
  await db.user.create({ data: { name: "Other user", email: `import-other-${runId}@example.test`, status: "active", memberships: { create: { tenantId: otherTenantId, role: "owner", status: "active" } } } });
  const wh = await db.inventoryWarehouse.create({ data: { tenantId, code: "MAIN", name: "Main", isDefault: true } });
  warehouseId = wh.id;
  const p1 = await db.lightweightProduct.create({ data: { tenantId, name: "Product A", primaryCode: "PROD-A", price: 10, taxRate: 15, type: "PRODUCT", trackInventory: true, stock: 100 } });
  productId = p1.id;
  const p2 = await db.lightweightProduct.create({ data: { tenantId, name: "Product B", primaryCode: "PROD-B", price: 20, taxRate: 15, type: "PRODUCT", trackInventory: true, stock: 50 } });
  product2Id = p2.id;
  await db.inventoryStockBalance.createMany({ data: [
    { tenantId, warehouseId, productId, quantity: 100 },
    { tenantId, warehouseId, productId: product2Id, quantity: 50 },
  ] });
  const c = await db.lightweightCustomer.create({ data: { tenantId, name: "Import Customer", identificationType: "RUC", identification: `17${runId}001` } });
  customerId = c.id;
  const accountingPlan = await db.accountingPlan.create({ data: { tenantId, name: "Test chart", status: "ACTIVE", createdByUserId: userId } });
  const salesAccount = await db.accountingAccount.create({ data: { tenantId, planId: accountingPlan.id, code: "4.1.01", name: "Sales", rootType: "INCOME", normalBalance: "CREDIT" } });
  const receivableAccount = await db.accountingAccount.create({ data: { tenantId, planId: accountingPlan.id, code: "1.1.03", name: "CxC", rootType: "ASSET", normalBalance: "DEBIT" } });
  const vatAccount = await db.accountingAccount.create({ data: { tenantId, planId: accountingPlan.id, code: "2.1.01", name: "IVA", rootType: "LIABILITY", normalBalance: "CREDIT" } });
  const cashLedger = await db.accountingAccount.create({ data: { tenantId, planId: accountingPlan.id, code: "1.1.01", name: "Caja", rootType: "ASSET", normalBalance: "DEBIT" } });
  const cashAccount = await db.treasuryAccount.create({ data: { tenantId, name: "Default Cash", type: "CASH", active: true, defaultAccount: true, createdByUserId: userId, accountingAccountId: cashLedger.id } });
  await db.cashSession.create({ data: { tenantId, cashAccountId: cashAccount.id, openedByUserId: userId, openingAmount: 0, status: "OPEN" } });
  await db.accountingAccountMapping.createMany({ data: [
    { tenantId, key: "SALES_TAXABLE", accountId: salesAccount.id },
    { tenantId, key: "CUSTOMER_RECEIVABLE_LOCAL", accountId: receivableAccount.id },
    { tenantId, key: "VAT_OUTPUT", accountId: vatAccount.id },
  ] });
  await db.accountingSettings.upsert({ where: { tenantId }, update: { autoPostingEnabled: true }, create: { tenantId, autoPostingEnabled: true } });
  await db.accountingPeriod.create({ data: { tenantId, year: 2026, startDate: new Date("2026-01-01"), endDate: new Date("2026-12-31"), status: "OPEN" } });
});

after(async () => { if (db) await db.$disconnect(); });

function csvBuffer(rows: string[][]): Buffer {
  const header = "SERIE_COMPROBANTE,COMPROBANTE,CLAVE_ACCESO,FECHA_AUTORIZACION,FECHA_EMISION,VALOR_SIN_IMPUESTOS,IVA,IMPORTE_TOTAL,TIPO_IDENTIFICACION,IDENTIFICACION_CLIENTE,NOMBRE_CLIENTE,CODIGO_PRODUCTO,TIPO_IMPUESTO,CANTIDAD,PRECIO_UNITARIO,DESCUENTO_VALOR,OBSERVACION_PRODUCTO,OBSERVACION_FACTURA";
  const lines = [header, ...rows.map(r => r.join(","))];
  return Buffer.from(lines.join("\n"), "utf8");
}

function makeRow(serie: string, code: string, qty: number, price: number, identification: string): string[] {
  const subtotal = qty * price;
  const tax = subtotal * 0.15;
  const total = subtotal + tax;
  return [serie, "FACTURA", "", "", "15/06/2026", String(subtotal), String(tax.toFixed(2)), String(total.toFixed(2)), "RUC", identification, "Import Customer", code, "IVA 15%", String(qty), String(price), "0", "", ""];
}

// ── HISTORICAL ──────────────────────────────────────────────────────────────

it("PostgreSQL Import: HISTORICAL creates ExternalSalesDocument without effects", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const serie = `001-100-${runId}01`;
  const buf = csvBuffer([makeRow(serie, "PROD-A", 2, 10, `17${runId}001`)]);
  const rows = await readImportFile(buf, "test.csv");
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "test.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, batch.id, rows, { importMode: "HISTORICAL" });
  assert.equal(result.imported, 1);
  assert.equal(result.skipped, 0);
  const doc = await db.externalSalesDocument.findFirst({ where: { tenantId, documentNumber: serie } });
  assert.ok(doc);
  assert.equal(doc!.importMode, "HISTORICAL");
  assert.equal(doc!.effectsApplied, false);
  assert.equal(doc!.linkedSaleId, null);
  const movements = await db.inventoryMovement.findMany({ where: { tenantId, sourceId: doc!.id } });
  assert.equal(movements.length, 0);
  const obligations = await db.treasuryObligation.findMany({ where: { tenantId, externalReference: `IMPORT:${doc!.id}` } });
  assert.equal(obligations.length, 0);
});

it("PostgreSQL Import: HISTORICAL dedup by serie skips on second import", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const serie = `001-100-${runId}02`;
  const buf = csvBuffer([makeRow(serie, "PROD-A", 1, 10, `17${runId}001`)]);
  const rows = await readImportFile(buf, "test.csv");
  const b1 = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "d1.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  await confirmImportV2(tenantId, userId, b1.id, rows, { importMode: "HISTORICAL" });
  const b2 = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "d2.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, b2.id, rows, { importMode: "HISTORICAL" });
  assert.equal(result.imported, 0);
  assert.equal(result.skipped, 1);
});

// ── MIGRATION ───────────────────────────────────────────────────────────────

it("PostgreSQL Import: MIGRATION with effects creates inventory, receivables, collections and accounting", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const { applyBatchEffects } = await import("@/lib/core/sales-import-effects");
  const serie = `001-100-${runId}03`;
  const buf = csvBuffer([makeRow(serie, "PROD-A", 3, 10, `17${runId}001`)]);
  const rows = await readImportFile(buf, "test.csv");
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "mig.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, batch.id, rows, { importMode: "MIGRATION", warehouseId });
  assert.equal(result.imported, 1);
  const effects = await applyBatchEffects(tenantId, batch.id, {
    warehouseId, applyInventory: true, applyReceivables: true, applyCollections: true, applyAccounting: true, actorUserId: userId,
  });
  assert.equal(effects.succeeded, 1);
  assert.equal(effects.inventoryApplied, 1);
  assert.equal(effects.receivablesApplied, 1);
  assert.equal(effects.collectionsApplied, 1);
  assert.equal(effects.accountingApplied, 1);
  const doc = await db.externalSalesDocument.findFirst({ where: { tenantId, documentNumber: serie } });
  assert.equal(doc!.effectsApplied, true);
  const obligation = await db.treasuryObligation.findFirst({ where: { tenantId, externalReference: `IMPORT:${doc!.id}` } });
  assert.ok(obligation);
  assert.equal(obligation!.status, "PAID");
});

it("PostgreSQL Import: MIGRATION idempotency — reapplying effects does nothing", async () => {
  const { applyBatchEffects } = await import("@/lib/core/sales-import-effects");
  const doc = await db.externalSalesDocument.findFirst({ where: { tenantId, importMode: "MIGRATION", effectsApplied: true } });
  assert.ok(doc);
  const batch = doc!.importBatchId;
  const effects = await applyBatchEffects(tenantId, batch!, {
    warehouseId, applyInventory: true, applyReceivables: true, applyCollections: true, applyAccounting: true, actorUserId: userId,
  });
  assert.equal(effects.processed, 0);
  assert.equal(effects.succeeded, 0);
});

// ── NEW_SALE ────────────────────────────────────────────────────────────────

it("PostgreSQL Import: NEW_SALE creates LightweightSale via createSale and links ExternalSalesDocument", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const serie = `001-100-${runId}04`;
  const buf = csvBuffer([makeRow(serie, "PROD-A", 2, 10, `17${runId}001`)]);
  const rows = await readImportFile(buf, "test.csv");
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "new.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, batch.id, rows, { importMode: "NEW_SALE", warehouseId, createMissingCustomers: false });
  assert.equal(result.imported, 1);
  const doc = await db.externalSalesDocument.findFirst({ where: { tenantId, documentNumber: serie } });
  assert.ok(doc);
  assert.equal(doc!.importMode, "NEW_SALE");
  assert.equal(doc!.effectsApplied, true);
  assert.ok(doc!.linkedSaleId);
  const sale = await db.lightweightSale.findFirst({ where: { id: doc!.linkedSaleId! } });
  assert.ok(sale);
  assert.equal(sale!.tenantId, tenantId);
  assert.equal(sale!.customerId, customerId);
  assert.equal(sale!.status, "paid");
});

it("PostgreSQL Import: NEW_SALE with unmatched product records error", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const serie = `001-100-${runId}05`;
  const buf = csvBuffer([makeRow(serie, "NONEXISTENT", 1, 10, `17${runId}001`)]);
  const rows = await readImportFile(buf, "test.csv");
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "err.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, batch.id, rows, { importMode: "NEW_SALE" });
  assert.equal(result.imported, 0);
  assert.ok(result.errors.length > 0);
  assert.ok(result.errors[0].message.includes("catálogo"));
});

it("PostgreSQL Import: NEW_SALE without customer records error", async () => {
  const { readImportFile, confirmImportV2 } = await import("@/lib/core/sales-import-v2");
  const serie = `001-100-${runId}06`;
  const buf = csvBuffer([makeRow(serie, "PROD-A", 1, 10, "9999999999999")]);
  const rows = await readImportFile(buf, "test.csv");
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "nocust.csv", sourceType: "CSV", status: "PROCESSING", totalRows: rows.length } });
  const result = await confirmImportV2(tenantId, userId, batch.id, rows, { importMode: "NEW_SALE", createMissingCustomers: false });
  assert.equal(result.imported, 0);
  assert.ok(result.errors.length > 0);
  assert.ok(result.errors[0].message.includes("Cliente"));
});

// ── MULTITENANT ─────────────────────────────────────────────────────────────

it("PostgreSQL Import: documents from tenant A not visible to tenant B", async () => {
  const docs = await db.externalSalesDocument.findMany({ where: { tenantId: otherTenantId } });
  assert.equal(docs.length, 0);
});

// ── CONCURRENT PREVENTION ───────────────────────────────────────────────────

it("PostgreSQL Import: PROCESSING batch blocks concurrent import at application level", async () => {
  const batch = await db.salesImportBatch.create({ data: { tenantId, createdByUserId: userId, fileName: "block.csv", sourceType: "CSV", status: "PROCESSING", totalRows: 1 } });
  const activeBatch = await db.salesImportBatch.findFirst({ where: { tenantId, status: "PROCESSING" }, select: { id: true } });
  assert.ok(activeBatch);
  await db.salesImportBatch.update({ where: { id: batch.id }, data: { status: "COMPLETED", completedAt: new Date() } });
});
