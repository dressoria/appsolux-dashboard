import assert from "node:assert/strict";
import test, { mock, type TestContext } from "node:test";
import { resolve } from "node:path";
import { Prisma } from "@prisma/client";
import { treasuryStore } from "./treasury/test-store";
import { defaultSriPaymentCode } from "./pos-checkout";
import { salePaymentMoney, settledSaleAmount, validateSalePayments } from "./sale-payment-validation";

const D = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
mock.module(resolve("lib/core/tenant-operational-access.ts"), { namedExports: { requireTenantOperationalAccess: async () => undefined } });
let userRole = "owner", authenticated = true;
mock.module(resolve("lib/auth/current-user.ts"), { namedExports: { getCurrentUser: async () => authenticated ? { id: "actor-a", role: userRole } : null } });
mock.module(resolve("lib/tenant/current-tenant.ts"), { namedExports: { getCurrentTenant: async () => ({ id: "tenant-a" }) } });
let pos: typeof import("./lightweight-pos");
test.before(async () => { pos = await import("./lightweight-pos"); });
test.beforeEach(() => { userRole = "owner"; authenticated = true; });

function setup(t: TestContext, withSale = false) {
  const store = treasuryStore(t, ["lightweightProduct", "lightweightSaleItem", "inventoryWarehouse", "inventoryMovement", "inventoryStockBalance", "saleRefundObligation", "saleRefund"]);
  const queryRaw = store.db.$queryRaw;
  Object.assign(store.db, { $queryRaw: async (query: Prisma.Sql | TemplateStringsArray, ...values: unknown[]) => {
    const sql = Array.isArray(query) ? query.join("?") : (query as Prisma.Sql).sql;
    if (sql.includes("pg_advisory_xact_lock") && values.length === 2 && typeof values[1] === "string" && /^pos-(sale|payment):/.test(values[1])) return [];
    return queryRaw(query as TemplateStringsArray, ...values);
  } });
  store.seed("lightweightCustomer", { id: "customer-a", balance: D(withSale ? 100 : 0) });
  store.seed("lightweightProduct", { id: "product-a", isActive: true, type: "SERVICE", trackInventory: false, name: "Servicio", price: D(100), taxRate: D(0), cost: D(0), stock: 0, comboItems: [] });
  const create = store.db.lightweightSale.create;
  Object.assign(store.db.lightweightSale, { create: async (args: Prisma.LightweightSaleCreateArgs) => {
    const sale = await create(args);
    const nested = args.data.payments?.create;
    for (const payment of Array.isArray(nested) ? nested : nested ? [nested] : []) {
      await store.db.lightweightPayment.create({ data: { ...payment, saleId: sale.id } as Prisma.LightweightPaymentUncheckedCreateInput });
    }
    return store.db.lightweightSale.findFirst({ where: { id: sale.id }, include: args.include });
  } });
  if (withSale) store.seed("lightweightSale", { id: "sale-a", customerId: "customer-a", status: "open", paymentStatus: "pending", total: D(100) });
  return store;
}
const newSale = (overrides: Partial<import("./lightweight-pos").CreateSaleInput> = {}) => ({ tenantId: "tenant-a", createdByUserId: "actor-a", customerId: "customer-a", paymentMethod: "cash" as const, items: [{ productId: "product-a", quantity: 1 }], ...overrides });

test("payment amounts reject negative, infinite, fractional cents and oversized values", () => {
  for (const value of [-1, NaN, Infinity, "0.001", "10000000000", "", null]) assert.throws(() => salePaymentMoney(value));
  assert.equal(salePaymentMoney("0.01").toFixed(2), "0.01");
});
test("cash received produces audited change without overpaying the sale", () => {
  const result = validateSalePayments(D(100), { paymentMethod: "cash", paidAmount: 100, cashReceived: 120 });
  assert.equal(result.paid.toFixed(2), "100.00"); assert.equal(result.change.toFixed(2), "20.00");
  assert.throws(() => validateSalePayments(D(100), { paymentMethod: "cash", paidAmount: 100, cashReceived: 90 }), /alcanza/);
});
test("combined cash, bank and credit separate actual collections from debt", () => {
  const result = validateSalePayments(D(100), { paymentMethod: "cash", payments: [{ method: "cash", amount: 20 }, { method: "transfer", amount: 30, referenceNumber: "BANK-123" }, { method: "credit", amount: 50 }] });
  assert.equal(result.paid.toFixed(2), "50.00"); assert.equal(result.payments[2].amount.toFixed(2), "0.00");
  assert.equal(result.payments[1].referenceNumber, "BANK-123");
});
test("overpayments and invalid combined methods reject instead of clamping or falling back", () => {
  assert.throws(() => validateSalePayments(D(100), { paymentMethod: "cash", paidAmount: 100.01 }), /supera/);
  assert.throws(() => validateSalePayments(D(100), { paymentMethod: "cash", payments: [{ method: "cash", amount: -1 }] }));
  assert.throws(() => validateSalePayments(D(100), { paymentMethod: "invalid" as "cash" }));
});
test("cheques require the existing clearing flow and are never treated as cash", () => {
  assert.throws(() => validateSalePayments(D(100), { paymentMethod: "check", paidAmount: 100 }), /cheque.*Tesorería/);
});
test("SRI payment suggestions retain debit versus credit card distinction", () => {
  assert.equal(defaultSriPaymentCode("debit_card"), "16"); assert.equal(defaultSriPaymentCode("credit_card"), "19"); assert.equal(defaultSriPaymentCode("transfer"), "20");
});
test("net commercial settlement includes applied advances, excludes debt placeholders and reversed history", () => {
  assert.equal(settledSaleAmount([{ method: "credit", amount: D(100) }, { method: "advance", amount: D(25) }, { method: "cash", amount: D(20) }, { method: "transfer", amount: D(30), reversedAt: new Date() }]).toFixed(2), "45.00");
});

test("cash sale updates status and records actual tender/change with authenticated actor", async (t) => {
  const store = setup(t);
  const sale = await pos.createSale(newSale({ requestKey: "cash-sale-1", cashReceived: 120 }));
  assert.equal(sale.paymentStatus, "paid"); assert.equal(sale.payments[0].amount.toFixed(2), "100.00");
  const log = store.rows("auditLog")[0]; assert.equal(log.userId, "actor-a");
  assert.deepEqual((log.metadata as Prisma.JsonObject).change, "20.00");
});
test("bank transfer sale preserves reference/voucher and does not manufacture a bank movement without configured treasury", async (t) => {
  const store = setup(t);
  const sale = await pos.createSale(newSale({ requestKey: "bank-sale-1", paymentMethod: "transfer", referenceNumber: "BANK-1", voucherNumber: "receipt.pdf" }));
  assert.equal(sale.paymentStatus, "paid"); assert.equal(sale.payments[0].referenceNumber, "BANK-1"); assert.equal(sale.payments[0].voucherNumber, "receipt.pdf");
  assert.equal(store.rows("treasuryMovement").length, 0);
});
test("credit sale creates full customer debt with zero collection", async (t) => {
  const store = setup(t); const sale = await pos.createSale(newSale({ requestKey: "credit-sale-1", paymentMethod: "credit" }));
  assert.equal(sale.paymentStatus, "pending"); assert.equal(sale.payments[0].amount.toFixed(2), "0.00"); assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 100);
});
test("combined partial sale records remaining customer debt consistently", async (t) => {
  const store = setup(t); const sale = await pos.createSale(newSale({ requestKey: "mixed-sale-1", payments: [{ method: "cash", amount: 20 }, { method: "transfer", amount: 30 }, { method: "credit", amount: 50 }] }));
  assert.equal(sale.paymentStatus, "partial"); assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 50); assert.equal(settledSaleAmount(sale.payments).toFixed(2), "50.00");
});
test("same sale request retries and concurrent submissions create one sale", async (t) => {
  const store = setup(t); const input = newSale({ requestKey: "repeat-sale-1" });
  const sales = await Promise.all([pos.createSale(input), pos.createSale(input)]);
  assert.equal(sales[0].id, sales[1].id); assert.equal(store.rows("lightweightSale").length, 1); assert.equal(store.rows("lightweightPayment").length, 1);
  await assert.rejects(pos.createSale({ ...input, paidAmount: 90 }), /otros datos/);
});
test("partial payment then settlement ignores credit placeholders and records account/reference", async (t) => {
  const store = setup(t, true); store.seed("lightweightPayment", { saleId: "sale-a", method: "credit", amount: D(100) });
  let sale = await pos.addSalePayment({ tenantId: "tenant-a", createdByUserId: "actor-a", saleId: "sale-a", method: "transfer", amount: 40, referenceNumber: "PARTIAL-1", requestKey: "partial-payment-1" });
  assert.equal(sale.paymentStatus, "partial"); assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 60);
  sale = await pos.addSalePayment({ tenantId: "tenant-a", createdByUserId: "actor-a", saleId: "sale-a", method: "cash", amount: 60, requestKey: "full-payment-1", cashReceived: 70 });
  assert.equal(sale.paymentStatus, "paid"); assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 0);
  assert.equal(sale.payments.find((payment) => payment.referenceNumber === "PARTIAL-1")?.amount.toFixed(2), "40.00");
});
test("duplicate partial payment key is replay-safe, changed payload and overpayment reject", async (t) => {
  const store = setup(t, true); const input = { tenantId: "tenant-a", saleId: "sale-a", method: "cash" as const, amount: 30, requestKey: "repeat-payment-1" };
  await pos.addSalePayment(input); await pos.addSalePayment(input);
  assert.equal(store.rows("lightweightPayment").length, 1);
  await assert.rejects(pos.addSalePayment({ ...input, amount: 20 }), /otros datos/);
  await assert.rejects(pos.addSalePayment({ ...input, amount: 80, requestKey: "overpayment-1" }), /supera/);
});
test("simultaneous payments cannot exceed the remaining balance", async (t) => {
  const store = setup(t, true);
  const outcomes = await Promise.allSettled(["one", "two"].map((part) => pos.addSalePayment({ tenantId: "tenant-a", saleId: "sale-a", method: "cash", amount: 70, requestKey: `concurrent-${part}` })));
  assert.equal(outcomes.filter((outcome) => outcome.status === "fulfilled").length, 1); assert.equal(store.rows("lightweightPayment").length, 1);
});
test("payment failure rolls back the payment row, customer debt and sale status", async (t) => {
  const store = setup(t, true); store.failAfter("auditLog", 0);
  await assert.rejects(pos.addSalePayment({ tenantId: "tenant-a", saleId: "sale-a", method: "cash", amount: 50, requestKey: "rollback-payment" }), /INJECTED_FAILURE/);
  assert.equal(store.rows("lightweightPayment").length, 0); assert.equal(Number(store.rows("lightweightCustomer")[0].balance), 100); assert.equal(store.rows("lightweightSale")[0].paymentStatus, "pending");
});
test("a different tenant cannot collect or mutate the sale", async (t) => {
  const store = setup(t, true);
  await assert.rejects(pos.addSalePayment({ tenantId: "tenant-b", saleId: "sale-a", method: "cash", amount: 20, requestKey: "foreign-payment" }), /encontrada/);
  assert.equal(store.rows("lightweightPayment").length, 0);
});
test("HTTP payment and sale endpoints reject viewer before any financial write", async () => {
  userRole = "viewer";
  const saleRoute = await import("../..//app/api/basic/sales/route");
  const paymentRoute = await import("../../app/api/basic/sales/[saleId]/payments/route");
  assert.equal((await saleRoute.POST(new Request("http://local/api/basic/sales", { method: "POST", body: "{}" }))).status, 403);
  assert.equal((await paymentRoute.POST(new Request("http://local/api/basic/sales/sale-a/payments", { method: "POST", body: "{}" }), { params: Promise.resolve({ saleId: "sale-a" }) })).status, 403);
});
