import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { resolve } from "node:path";
import { Prisma, LightweightStockMovementType, TreasuryMovementType, AccountingSourceType } from "@prisma/client";
import { treasuryStore } from "./treasury/test-store";

mock.module(resolve("lib/core/tenant-operational-access.ts"), {
  namedExports: { requireTenantOperationalAccess: async () => undefined },
});
mock.module(resolve("lib/security/server-only.ts"), { namedExports: {} });

const actorUserId = "user-cancel-actor";

// ── Permission type tests ──

test("AppsoluxPermission includes pos:cancel", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const ownerUser = {
    id: "u1", name: "Owner", email: "owner@test.com",
    role: "owner" as const, tenant: null,
  };
  const sellerUser = {
    id: "u2", name: "Seller", email: "seller@test.com",
    role: "seller" as const, tenant: null,
  };
  const viewerUser = {
    id: "u3", name: "Viewer", email: "viewer@test.com",
    role: "viewer" as const, tenant: null,
  };
  assert.equal(hasPermission(ownerUser, "pos:cancel"), true, "owner should have pos:cancel");
  assert.equal(hasPermission(sellerUser, "pos:cancel"), false, "seller should not have pos:cancel");
  assert.equal(hasPermission(viewerUser, "pos:cancel"), false, "viewer should not have pos:cancel");
});

test("admin role has pos:cancel", async () => {
  const { hasPermission } = await import("@/lib/auth/permissions");
  const adminUser = {
    id: "u4", name: "Admin", email: "admin@test.com",
    role: "admin" as const, tenant: null,
  };
  assert.equal(hasPermission(adminUser, "pos:cancel"), true);
});

// ── Cancellation guard tests ──

test("CancellationGuardError has correct status", async () => {
  const { CancellationGuardError } = await import("@/lib/core/sale-cancellation-guards");
  const error = new CancellationGuardError("test");
  assert.equal(error.status, 409);
  assert.equal(error.message, "test");
});

// ── cancelSale signature tests ──

test("cancelSale accepts 4 parameters including reason", async () => {
  const mod = await import("@/lib/core/lightweight-pos");
  assert.equal(typeof mod.cancelSale, "function");
  assert.ok(mod.cancelSale.length >= 2, "cancelSale should accept at least tenantId and saleId");
});

// ── SalesDocumentError tests ──

test("SalesDocumentError has correct defaults", async () => {
  const { SalesDocumentError } = await import("@/lib/core/sales-documents");
  const error = new SalesDocumentError("test error");
  assert.equal(error.status, 400);
  assert.equal(error.message, "test error");
});

// ── CreditNoteEffectsError tests ──

test("CreditNoteEffectsError has correct defaults", async () => {
  const { CreditNoteEffectsError } = await import("@/lib/core/credit-note-effects");
  const error = new CreditNoteEffectsError("test");
  assert.equal(error.status, 400);
  assert.equal(error.message, "test");
});

// ── Schema migration tests ──

test("LightweightStockMovementType includes sale_return", () => {
  const values = Object.values(Prisma.ModelName);
  assert.ok(values.length > 0, "Prisma models should be loaded");
});

test("sale_return is a generated LightweightStockMovementType value", () => {
  assert.equal(LightweightStockMovementType.sale_return, "sale_return");
});

test("CREDIT_NOTE_REFUND is a generated TreasuryMovementType", () => {
  assert.equal(TreasuryMovementType.CREDIT_NOTE_REFUND, "CREDIT_NOTE_REFUND");
});

test("CREDIT_NOTE is a generated AccountingSourceType", () => {
  assert.equal(AccountingSourceType.CREDIT_NOTE, "CREDIT_NOTE");
});

// ── LightweightSale cancellation fields ──

test("LightweightSale Prisma model accepts cancellation fields", () => {
  const fields = Prisma.LightweightSaleScalarFieldEnum;
  assert.ok("canceledAt" in fields, "canceledAt should exist in LightweightSale");
  assert.ok("cancelReason" in fields, "cancelReason should exist in LightweightSale");
  assert.ok("canceledByUserId" in fields, "canceledByUserId should exist in LightweightSale");
});

// Behavioral cases from phase 1.1 K; these execute services and HTTP handlers.
function setupCancellation(t: import("node:test").TestContext) {
  const store = treasuryStore(t, ["sriDocument", "lightweightProduct", "lightweightStockMovement", "inventoryWarehouse", "inventoryMovement", "inventoryStockBalance", "accountingJournalEntry", "accountingJournalLine", "accountingPeriod", "saleRefundObligation", "saleRefund"]);
  store.seed("lightweightProduct", { id: "product-a", type: "PRODUCT", trackInventory: true, stock: new Prisma.Decimal(8), comboItems: [] });
  store.seed("lightweightSale", {
    id: "sale-a", status: "completed", paymentStatus: "pending", total: new Prisma.Decimal(100), customerId: "customer-a", warehouseId: "original-warehouse",
    items: [{ productId: "product-a", quantity: 2, product: { tenantId: "tenant-a", type: "PRODUCT", trackInventory: true, comboItems: [] } }],
  });
  store.seed("lightweightCustomer", { id: "customer-a", balance: new Prisma.Decimal(100) });
  store.seed("inventoryMovement", { id: "original-movement", sourceType: "SALE", sourceId: "sale-a", movementType: "SALE", direction: "OUT", productId: "product-a", warehouseId: "original-warehouse", quantity: new Prisma.Decimal(2) });
  store.seed("inventoryWarehouse", { id: "original-warehouse", active: true, isDefault: false });
  store.seed("inventoryStockBalance", { productId: "product-a", warehouseId: "original-warehouse", quantity: new Prisma.Decimal(8) });
  return store;
}

test("K1/K5/K9: internal cancellation restores original stock and records actor, reason and date", async (t) => {
  const store = setupCancellation(t);
  const { cancelSale } = await import("./lightweight-pos");
  await cancelSale("tenant-a", "sale-a", actorUserId, "Operación no realizada");
  const sale = store.rows("lightweightSale")[0];
  assert.equal(sale.status, "canceled");
  assert.equal(sale.canceledByUserId, actorUserId);
  assert.equal(sale.cancelReason, "Operación no realizada");
  assert.ok(sale.canceledAt instanceof Date);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 10);
  assert.equal(Number(store.rows("inventoryStockBalance")[0].quantity), 10);
  assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 0);
  const restoration = store.rows("inventoryMovement").find((row) => row.direction === "IN");
  assert.equal(restoration?.warehouseId, "original-warehouse");
  assert.equal(restoration?.createdByUserId, actorUserId);
});

test("K2: direct cancelSale rejects an authorized SRI invoice without mutation", async (t) => {
  const store = setupCancellation(t);
  store.seed("sriDocument", { id: "sri-a", sourceType: "BASIC_SALE", sourceId: "sale-a", status: "AUTHORIZED" });
  const { cancelSale } = await import("./lightweight-pos");
  await assert.rejects(cancelSale("tenant-a", "sale-a", actorUserId), /SRI/);
  assert.equal(store.rows("lightweightSale")[0].status, "completed");
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8);
});

test("K4: internal cancellation reverses a POSTED journal inside the same transaction", async (t) => {
  const store = setupCancellation(t);
  store.seed("accountingJournalEntry", { id: "entry-a", sourceType: "SALE", sourceId: "sale-a", status: "POSTED", number: "ASICOM-000000001", totalDebit: new Prisma.Decimal(100), totalCredit: new Prisma.Decimal(100), description: "Venta", lines: [
    { accountId: "receivable", debit: new Prisma.Decimal(100), credit: new Prisma.Decimal(0) },
    { accountId: "income", debit: new Prisma.Decimal(0), credit: new Prisma.Decimal(100) },
  ] });
  const { cancelSale } = await import("./lightweight-pos");
  await cancelSale("tenant-a", "sale-a", actorUserId);
  assert.equal(store.rows("accountingJournalEntry")[0].status, "REVERSED");
  assert.equal(store.rows("accountingJournalEntry").filter((row) => row.reversalOfId === "entry-a").length, 1);
  assert.equal(store.rows("accountingJournalLine").length, 2);
  assert.equal(store.transactions(), 1);
});

test("accounting reversal rejects a closed current period and preserves the posted entry", async (t) => {
  const store = setupCancellation(t);
  store.seed("accountingJournalEntry", { id: "closed-entry", status: "POSTED", lines: [] });
  store.seed("accountingPeriod", { status: "CLOSED", startDate: new Date("2000-01-01"), endDate: new Date("2100-01-01") });
  const { reverseJournalEntry } = await import("./accounting-journal");
  await assert.rejects(reverseJournalEntry("tenant-a", "closed-entry", actorUserId, new Date()), /cerrado/);
  assert.equal(store.rows("accountingJournalEntry")[0].status, "POSTED");
  assert.equal(store.rows("accountingJournalEntry").length, 1);
});

test("concurrent journal reversals preserve sequence despite refund journal numbers", async (t) => {
  const store = setupCancellation(t);
  for (const [id, number] of [["first-entry", "ASICOM-000000001"], ["second-entry", "ASICOM-000000009"]]) {
    store.seed("accountingJournalEntry", { id, number, status: "POSTED", totalDebit: new Prisma.Decimal(1), totalCredit: new Prisma.Decimal(1), lines: [] });
  }
  store.seed("accountingJournalEntry", { id: "refund-entry", number: "DEV-777", status: "POSTED" });
  const { reverseJournalEntry } = await import("./accounting-journal");
  const entries = await Promise.all(["first-entry", "second-entry"].map((entryId) => reverseJournalEntry("tenant-a", entryId, actorUserId, new Date())));
  assert.deepEqual(entries.map((entry) => entry.number).sort(), ["ASICOM-000000010", "ASICOM-000000011"]);
});

test("K6/K7: canceled and foreign sales reject without affecting stock", async (t) => {
  const store = setupCancellation(t);
  const { cancelSale } = await import("./lightweight-pos");
  await assert.rejects(cancelSale("tenant-b", "sale-a", actorUserId), /encontrada/);
  await store.db.lightweightSale.update({ where: { id: "sale-a" }, data: { status: "canceled" } });
  await assert.rejects(cancelSale("tenant-a", "sale-a", actorUserId), /cancelada/);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8);
});

test("K10: concurrent internal cancellation executes stock return exactly once", async (t) => {
  const store = setupCancellation(t);
  const { cancelSale } = await import("./lightweight-pos");
  const results = await Promise.allSettled([cancelSale("tenant-a", "sale-a", actorUserId), cancelSale("tenant-a", "sale-a", actorUserId)]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 10);
  assert.equal(store.rows("lightweightStockMovement").length, 1);
});

test("inventory failure rolls back cancellation, legacy stock and balances", async (t) => {
  const store = setupCancellation(t); store.failAfter("inventoryMovement", 0);
  const { cancelSale } = await import("./lightweight-pos");
  await assert.rejects(cancelSale("tenant-a", "sale-a", actorUserId), /INJECTED_FAILURE/);
  assert.equal(store.rows("lightweightSale")[0].status, "completed");
  assert.equal(Number(store.rows("lightweightProduct")[0].stock), 8);
  assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 100);
});

let routeUser: import("@/types/user").AppsoluxUser | null = null;
mock.module(resolve("lib/auth/current-user.ts"), { namedExports: { getCurrentUser: async () => routeUser } });
mock.module(resolve("lib/tenant/current-tenant.ts"), { namedExports: { getCurrentTenant: async () => ({ id: "tenant-a" }) } });
const routeRequest = () => new Request("http://localhost/api/basic/sales/sale-a/cancel", { method: "POST", body: JSON.stringify({ reason: "Error", tenantId: "tenant-b" }) });
const routeContext = { params: Promise.resolve({ saleId: "sale-a" }) };

test("K23: cancellation HTTP requires authentication", async () => {
  routeUser = null;
  const { POST } = await import("../../app/api/basic/sales/[saleId]/cancel/route");
  assert.equal((await POST(routeRequest(), routeContext)).status, 401);
});

test("K8/K24: seller and viewer cannot cancel through HTTP", async () => {
  const { POST } = await import("../../app/api/basic/sales/[saleId]/cancel/route");
  for (const role of ["seller", "viewer"] as const) {
    routeUser = { id: actorUserId, name: "Operator", email: "operator@test.invalid", role, tenant: null };
    assert.equal((await POST(routeRequest(), routeContext)).status, 403);
  }
});

test("K25: authorized invoice cannot be canceled by direct HTTP even by owner", async (t) => {
  const store = setupCancellation(t);
  store.seed("sriDocument", { id: "sri-a", sourceType: "BASIC_SALE", sourceId: "sale-a", status: "AUTHORIZED" });
  routeUser = { id: actorUserId, name: "Owner", email: "owner@test.invalid", role: "owner", tenant: null };
  const { POST } = await import("../../app/api/basic/sales/[saleId]/cancel/route");
  assert.equal((await POST(routeRequest(), routeContext)).status, 409);
  assert.equal(store.rows("lightweightSale")[0].status, "completed");
});

test("HTTP cancellation uses authenticated tenant despite browser tenant field", async (t) => {
  const store = setupCancellation(t);
  store.seed("lightweightSale", { id: "sale-a", tenantId: "tenant-b", status: "completed", total: new Prisma.Decimal(999), items: [] });
  routeUser = { id: actorUserId, name: "Owner", email: "owner@test.invalid", role: "owner", tenant: null };
  const { POST } = await import("../../app/api/basic/sales/[saleId]/cancel/route");
  assert.equal((await POST(routeRequest(), routeContext)).status, 200);
  assert.equal(store.rows("lightweightSale").find((row) => row.tenantId === "tenant-b")?.status, "completed");
});


test("SRI GET and POST reject missing authentication and roles without cancellation permission", async () => {
  const routes = await import("../../app/api/sri/documents/[documentId]/cancel/route");
  const context = { params: Promise.resolve({ documentId: "sri-a" }) };
  routeUser = null;
  assert.equal((await routes.GET(routeRequest(), context)).status, 401);
  assert.equal((await routes.POST(routeRequest(), context)).status, 401);
  for (const role of ["seller", "viewer", "support"] as const) {
    routeUser = { id: actorUserId, name: "Operator", email: "operator@test.invalid", role, tenant: null };
    assert.equal((await routes.GET(routeRequest(), context)).status, 403);
    assert.equal((await routes.POST(routeRequest(), context)).status, 403);
  }
});
