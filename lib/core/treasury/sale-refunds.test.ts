import assert from "node:assert/strict";
import test, { mock, type TestContext } from "node:test";
import { resolve } from "node:path";
import { Prisma } from "@prisma/client";
import { treasuryStore } from "./test-store";

let refunds: typeof import("./sale-refunds");
let route: typeof import("../../../app/api/basic/sales/[saleId]/refunds/route");
let currentUser: { id: string; role: string; tenant: { id: string } } | null = { id: "user-a", role: "owner", tenant: { id: "tenant-a" } };
test.before(async () => {
  mock.module(resolve("lib/core/tenant-operational-access.ts"), { namedExports: { requireTenantOperationalAccess: async () => undefined } });
  mock.module(resolve("lib/auth/current-user.ts"), { namedExports: { getCurrentUser: async () => currentUser } });
  mock.module(resolve("lib/tenant/current-tenant.ts"), { namedExports: { getCurrentTenant: async () => ({ id: "tenant-a" }) } });
  refunds = await import("./sale-refunds");
  route = await import("../../../app/api/basic/sales/[saleId]/refunds/route");
});
const D = (v: number) => new Prisma.Decimal(v);
const actor = { tenantId: "tenant-a", userId: "user-a" };
function setup(t: TestContext, method = "transfer") {
  const store = treasuryStore(t, ["saleRefundObligation", "saleRefund", "accountingJournalEntry", "accountingJournalLine", "accountingAccount", "accountingAccountMapping", "accountingPeriod"]);
  store.seed("lightweightSale", { id: "sale-a", status: "canceled", total: D(100), paymentStatus: "paid" });
  store.seed("lightweightPayment", { id: "payment-a", saleId: "sale-a", method, amount: D(100), createdAt: new Date(Date.now() - 3600000) });
  store.seed("treasuryAccount", { id: "original-account", type: method === "cash" ? "CASH" : method === "card" ? "CARD" : "BANK" });
  store.seed("treasuryAccount", { id: "refund-account", type: "BANK", openingBalance: D(1000) });
  store.seed("treasuryMovement", { id: "collection-a", accountId: "original-account", salePaymentId: "payment-a", sourceType: "SALE_PAYMENT", sourceId: "payment-a", direction: "IN", movementType: method === "card" ? "CARD_COLLECTION" : "SALE_COLLECTION", amount: D(100), cashSessionId: method === "cash" ? "original-closed" : null });
  for (const [id, rootType] of [["funds-ledger", "ASSET"], ["receivable-ledger", "ASSET"], ["liability-ledger", "LIABILITY"], ["expense-ledger", "COST_EXPENSE"]]) {
    store.seed("accountingAccount", { id, rootType, active: true, allowsPosting: true, isGroup: false });
  }
  if (method === "card") store.seed("cardTransaction", { id: "card-a", saleId: "sale-a", sourceId: "payment-a", status: "SETTLED", grossAmount: D(100), netAmount: D(97), feeAmount: D(3), bankMovementId: "bank-settlement" });
  return store;
}
function input(extra: Record<string, unknown> = {}) {
  return { amount: "40.00", method: "transfer", salePaymentId: "payment-a", accountId: "refund-account", ledgerAccountId: "funds-ledger", expenseAccountId: "expense-ledger", reference: "refund-ref-1", evidence: "comprobante:bank-refund-1.pdf", paidAt: new Date(Date.now() - 1000).toISOString(), requestKey: "request-1", ...extra };
}
async function debt(store: ReturnType<typeof setup>) {
  return store.db.$transaction((tx) => refunds.createSaleRefundObligation(tx, actor, "sale-a"));
}

test("cancellation records pending debt without money out, preserving SETTLED and original paid status", async (t) => {
  const store = setup(t, "card"); const original = store.rows("cardTransaction");
  const result = await debt(store);
  assert.equal(Number(result?.collectedAmount), 100); assert.equal(Number(result?.refundedAmount), 0);
  assert.equal(store.rows("treasuryMovement").length, 1); assert.deepEqual(store.rows("cardTransaction"), original);
  assert.equal(store.rows("lightweightSale")[0].paymentStatus, "paid");
  assert.equal(store.rows("accountingJournalEntry").length, 0, "no original sale journal means no invented receivable");
});
test("reversed collections do not create a second refund debt", async (t) => {
  const store = setup(t);
  await store.db.lightweightPayment.updateMany({ data: { reversedAt: new Date(), reversedByUserId: actor.userId, reversalReason: "Pago devuelto con evidencia" } });
  assert.equal(await debt(store), null);
  assert.equal(store.rows("saleRefundObligation").length, 0);
  assert.equal(store.rows("treasuryMovement").length, 1);
});
test("advance applications cannot be refunded as newly collected cash", async (t) => {
  const store = setup(t, "advance");
  assert.equal(await debt(store), null);
  assert.equal(store.rows("saleRefundObligation").length, 0);
});
test("pending debt creates balanced liability reclassification only when the sale was posted", async (t) => {
  const store = setup(t);
  store.seed("accountingJournalEntry", { id: "sale-entry", sourceType: "SALE", sourceId: "sale-a", status: "POSTED", lines: [{ accountId: "receivable-ledger", debit: D(100), credit: D(0) }] });
  store.seed("accountingAccountMapping", { key: "CUSTOMER_RECEIVABLE_LOCAL", accountId: "receivable-ledger" });
  store.seed("accountingAccountMapping", { key: "CUSTOMER_ADVANCE_LOCAL", accountId: "liability-ledger" });
  const result = await debt(store);
  assert.equal(result?.liabilityAccountId, "liability-ledger");
  assert.ok(result?.recognitionJournalEntryId);
  assert.equal(store.rows("treasuryMovement").length, 1);
  const lines = store.rows("accountingJournalLine"); assert.equal(lines.length, 2);
  assert.equal(Number(lines[0].debit), 100); assert.equal(Number(lines[1].credit), 100);
});
test("sale posted directly to one cash or bank asset reclassifies that asset without inventing receivables", async (t) => {
  const store = setup(t);
  store.seed("accountingJournalEntry", { id: "cash-sale-entry", sourceType: "SALE", sourceId: "sale-a", status: "POSTED", lines: [
    { accountId: "funds-ledger", debit: D(100), credit: D(0) },
    { accountId: "income-ledger", debit: D(0), credit: D(100) },
  ] });
  store.seed("accountingAccountMapping", { key: "CUSTOMER_ADVANCE_LOCAL", accountId: "liability-ledger" });
  await debt(store);
  const lines = store.rows("accountingJournalLine");
  assert.equal(lines[0].accountId, "funds-ledger"); assert.equal(Number(lines[0].debit), 100);
  assert.equal(lines[1].accountId, "liability-ledger");
  assert.equal(store.rows("treasuryMovement").length, 1);
});
test("ambiguous sale asset accounts block cancellation accounting without creating fictitious balances", async (t) => {
  const store = setup(t);
  store.seed("accountingJournalEntry", { sourceType: "SALE", sourceId: "sale-a", status: "POSTED", lines: [
    { accountId: "funds-ledger", debit: D(60), credit: D(0) },
    { accountId: "receivable-ledger", debit: D(40), credit: D(0) },
    { accountId: "income-ledger", debit: D(0), credit: D(100) },
  ] });
  store.seed("accountingAccountMapping", { key: "CUSTOMER_ADVANCE_LOCAL", accountId: "liability-ledger" });
  await assert.rejects(debt(store), /contrapartidas ambiguas/);
  assert.equal(store.rows("saleRefundObligation").length, 0);
  assert.equal(store.rows("accountingJournalLine").length, 0);
});
test("posted sale without valid liability mappings blocks debt atomically", async (t) => {
  const store = setup(t); store.seed("accountingJournalEntry", { sourceType: "SALE", sourceId: "sale-a", status: "POSTED" });
  await assert.rejects(debt(store), /Configure cuentas/);
  assert.equal(store.rows("saleRefundObligation").length, 0); assert.equal(store.rows("treasuryMovement").length, 1);
});
test("partial and full evidenced refunds preserve originals and cap the collected amount", async (t) => {
  const store = setup(t, "card"); await debt(store); const original = store.rows("cardTransaction");
  await refunds.recordSaleRefund(actor, "sale-a", input({ method: "card" }));
  assert.equal(Number(store.rows("saleRefundObligation")[0].refundedAmount), 40);
  await refunds.recordSaleRefund(actor, "sale-a", input({ amount: "60.00", method: "card", requestKey: "request-2", reference: "ref-2" }));
  assert.equal(Number(store.rows("saleRefundObligation")[0].refundedAmount), 100);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input({ amount: "0.01", requestKey: "request-3", reference: "ref-3" })), /supera/);
  assert.equal(store.rows("treasuryMovement").filter((m) => m.direction === "OUT").length, 2);
  assert.equal(store.rows("accountingJournalLine").length, 4);
  assert.deepEqual(store.rows("cardTransaction"), original);
  assert.equal(Number(store.rows("treasuryMovement").find((m) => m.id === "collection-a")?.amount), 100);
});
test("same request is idempotent; payload changes and duplicate references are rejected", async (t) => {
  const store = setup(t); await debt(store); const request = input();
  const first = await refunds.recordSaleRefund(actor, "sale-a", request);
  assert.equal((await refunds.recordSaleRefund(actor, "sale-a", request)).id, first.id);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", { ...request, amount: "30.00" }), /otros datos/);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", { ...request, requestKey: "new-key" }), /referencia/);
  assert.equal(store.rows("saleRefund").length, 1);
});
test("concurrent refunds exceeding the collection produce exactly one outflow", async (t) => {
  const store = setup(t); await debt(store);
  const result = await Promise.allSettled([
    refunds.recordSaleRefund(actor, "sale-a", input({ amount: "70.00" })),
    refunds.recordSaleRefund(actor, "sale-a", input({ amount: "70.00", reference: "ref-2", requestKey: "request-2" })),
  ]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(store.rows("saleRefund").length, 1); assert.equal(Number(store.rows("saleRefundObligation")[0].refundedAmount), 70);
});
test("accounting failure rolls back refund, money movement and debt balance", async (t) => {
  const store = setup(t); await debt(store); store.failAfter("accountingJournalLine", 0);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input()), /INJECTED_FAILURE/);
  assert.equal(store.rows("saleRefund").length, 0); assert.equal(store.rows("treasuryMovement").length, 1);
  assert.equal(Number(store.rows("saleRefundObligation")[0].refundedAmount), 0);
});
test("closed original cash session stays immutable; actual cash refund uses the current session", async (t) => {
  const store = setup(t, "cash");
  store.seed("cashSession", { id: "original-closed", cashAccountId: "original-account", status: "CLOSED", expectedClosingAmount: D(100), countedClosingAmount: D(100) });
  const historical = store.rows("cashSession"); await debt(store);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input({ method: "cash", accountId: "original-account" })), /sesión/);
  store.seed("cashSession", { id: "current-open", cashAccountId: "original-account", openedAt: new Date(Date.now() - 60000) });
  const result = await refunds.recordSaleRefund(actor, "sale-a", input({ method: "cash", accountId: "original-account" }));
  assert.equal(result.originalSessionId, "original-closed");
  assert.equal(store.rows("treasuryMovement").find((m) => m.id === result.movementId)?.cashSessionId, "current-open");
  assert.deepEqual(store.rows("cashSession").find((s) => s.id === "original-closed"), historical[0]);
});
test("tenant, original payment and account boundaries reject cross-tenant refunds", async (t) => {
  const store = setup(t); await debt(store);
  await assert.rejects(refunds.recordSaleRefund({ ...actor, tenantId: "tenant-b" }, "sale-a", input()), /empresa/);
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input({ salePaymentId: "foreign-payment" })), /Cobro/);
  store.seed("treasuryAccount", { id: "foreign-account", tenantId: "tenant-b", type: "BANK" });
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input({ accountId: "foreign-account" })), /Cuenta/);
  assert.equal(store.rows("saleRefund").length, 0);
});
for (const extra of [{ amount: "NaN" }, { amount: "1.001" }, { amount: "0" }, { evidence: "" }, { reference: "" }, { paidAt: new Date(Date.now() + 3600000).toISOString() }]) {
  test(`invalid actual refund input fails before writing: ${JSON.stringify(extra)}`, async (t) => {
    const store = setup(t); await debt(store);
    await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input(extra)));
    assert.equal(store.rows("saleRefund").length, 0);
  });
}
test("unsettled or missing card capture and pending checks cannot become refundable cash", async (t) => {
  const store = setup(t, "card");
  await store.db.cardTransaction.updateMany({ data: { status: "PENDING" } });
  await assert.rejects(debt(store), /acreditadas/);
  await store.db.cardTransaction.updateMany({ data: { sourceId: "different-payment", status: "SETTLED" } });
  await assert.rejects(debt(store), /SETTLED/);
  await store.db.lightweightPayment.updateMany({ data: { method: "check" } });
  await assert.rejects(debt(store), /cheques/);
  assert.equal(store.rows("saleRefundObligation").length, 0);
});
test("cash refund cannot be backdated into a historical session", async (t) => {
  const store = setup(t, "cash"); await debt(store);
  store.seed("cashSession", { cashAccountId: "original-account", openedAt: new Date(Date.now() - 60000) });
  await assert.rejects(refunds.recordSaleRefund(actor, "sale-a", input({ method: "cash", accountId: "original-account", paidAt: new Date(Date.now() - 120000).toISOString() })), /sesión/);
});
test("refund route requires authentication and cancellation permission", async (t) => {
  setup(t); const context = { params: Promise.resolve({ saleId: "sale-a" }) };
  const previous = currentUser; t.after(() => { currentUser = previous; });
  currentUser = null; assert.equal((await route.POST(new Request("http://localhost", { method: "POST" }), context)).status, 401);
  currentUser = { id: "viewer", role: "viewer", tenant: { id: "tenant-a" } };
  assert.equal((await route.GET(new Request("http://localhost"), context)).status, 403);
  assert.equal((await route.POST(new Request("http://localhost", { method: "POST" }), context)).status, 403);
});
test("refund HTTP endpoint derives tenant and responsible actor from the session", async (t) => {
  const store = setup(t); await debt(store);
  const previous = currentUser; currentUser = { id: "user-a", role: "owner", tenant: { id: "tenant-a" } }; t.after(() => { currentUser = previous; });
  const response = await route.POST(new Request("http://localhost/api/basic/sales/sale-a/refunds", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input(), tenantId: "tenant-b", responsibleUserId: "forged-user" }),
  }), { params: Promise.resolve({ saleId: "sale-a" }) });
  assert.equal(response.status, 200);
  const saved = store.rows("saleRefund")[0]; assert.equal(saved.tenantId, "tenant-a"); assert.equal(saved.responsibleUserId, "user-a");
});
test("database duplicate key maps to HTTP409 and rolls back the actual outflow", async (t) => {
  const store = setup(t); await debt(store);
  const previous = currentUser; currentUser = { id: "user-a", role: "owner", tenant: { id: "tenant-a" } }; t.after(() => { currentUser = previous; });
  t.mock.method(store.db.saleRefund, "create", async () => { throw new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "test" }); });
  const response = await route.POST(new Request("http://localhost/api/basic/sales/sale-a/refunds", { method: "POST", body: JSON.stringify(input()) }), { params: Promise.resolve({ saleId: "sale-a" }) });
  assert.equal(response.status, 409); assert.equal(store.rows("treasuryMovement").length, 1);
  assert.equal(Number(store.rows("saleRefundObligation")[0].refundedAmount), 0);
});
