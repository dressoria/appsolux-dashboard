import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { treasuryStore } from "./test-store";
import { amount, dec, localDay, nextDay } from "./domain";
import { confirmMatch, completeReconciliation, reconciliationDetail } from "./reconciliation";
import { accountBalance } from "./db";
import { cashSession, manualMovement, confirmPendingBankMovement, transfer } from "./accounts";
import { createObligation, collectOrPay, collectOrPayBatch, createAdvance, applyAdvance, reverseAdvanceApplication, reverseObligationPayment, partyStatement } from "./obligations";
import { treasuryApi } from "./api";
import { postSaleJournal } from "./accounting";
import { createCardCollection, settleCard } from "./cards";
import { createFinancialRequest } from "@/lib/client/financial-request";
import { settledDocumentAmount } from "@/lib/core/sale-payment-validation";

const actor = { tenantId: "tenant-a", userId: "user-a" };
function setup(t: TestContext, auto = false) {
  const s = treasuryStore(t);
  s.seed("lightweightCustomer", { id: "customer-a", isActive: true, balance: dec(0), name: "Cliente" });
  s.seed("lightweightSupplier", { id: "supplier-a", isActive: true, name: "Proveedor" });
  for (const [id, type, openingBalance] of [["cash-a", "CASH", 100], ["bank-a", "BANK", 1000], ["bank-b", "BANK", 0], ["card-a", "CARD", 0]] as const) {
    s.seed("treasuryAccount", { id, type, openingBalance: dec(openingBalance), accountingAccountId: `ledger-${id}`, feePercentage: dec(3), fixedFee: dec(0), settlementDays: 2 });
    s.seed("accountingAccount", { id: `ledger-${id}`, rootType: "ASSET", active: true, allowsPosting: true, isGroup: false });
  }
  s.seed("accountingSettings", { autoPostingEnabled: auto });
  const mappings = { CUSTOMER_RECEIVABLE_LOCAL: "ASSET", SUPPLIER_PAYABLE_LOCAL: "LIABILITY", CUSTOMER_ADVANCE_LOCAL: "LIABILITY", SUPPLIER_ADVANCE_LOCAL: "ASSET", TREASURY_BANK_FEES: "COST_EXPENSE", TREASURY_OTHER_INCOME: "INCOME", TREASURY_OTHER_EXPENSE: "COST_EXPENSE", TREASURY_CASH_DIFFERENCE_GAIN: "INCOME", TREASURY_CASH_DIFFERENCE_LOSS: "COST_EXPENSE", SALES_ZERO: "INCOME" };
  for (const [key, rootType] of Object.entries(mappings)) {
    s.seed("accountingAccount", { id: key, rootType, active: true, allowsPosting: true, isGroup: false });
    s.seed("accountingAccountMapping", { key, accountId: key });
  }
  return s;
}
const doc = (key: string, originalAmount = "100.00", partyId = "customer-a") => ({ partyId, originalAmount, issueDate: "2025-01-01", dueDate: "2025-02-01", requestKey: key, documentNumber: key });
const payment = (key: string, value = "40.00") => ({ accountId: "bank-a", amount: value, method: "transfer", reference: key, requestKey: key });

test("document and collection retries preserve the same records and reject changed amounts", async (t) => {
  const s = setup(t), input = doc("initial-a");
  const obligation = await createObligation(actor, "RECEIVABLE", input);
  assert.equal((await createObligation(actor, "RECEIVABLE", input)).id, obligation.id);
  await assert.rejects(createObligation(actor, "RECEIVABLE", { ...input, originalAmount: "101.00" }), /otros datos/);
  await collectOrPay(actor, obligation.id, "RECEIVABLE", payment("collect-a"));
  await collectOrPay(actor, obligation.id, "RECEIVABLE", payment("collect-a"));
  assert.equal(s.rows("treasuryMovement").length, 1);
  assert.equal(Number(s.rows("treasuryObligation")[0].balance), 60);
  await assert.rejects(collectOrPay(actor, obligation.id, "RECEIVABLE", payment("collect-a", "41.00")));
});
test("legacy applied advances settle debt without counting old credit placeholders as cash", async (t) => {
  const s = setup(t);
  s.seed("treasuryObligation", { id: "legacy-obligation", type: "RECEIVABLE", saleId: "legacy-sale", customerId: "customer-a", originalAmount: dec(100), paidAmount: dec(75), balance: dec(25) });
  s.seed("advanceApplication", { obligationId: "legacy-obligation", advanceId: "legacy-advance", amount: dec(25), salePaymentId: null, reversedAt: null });
  const payments = [{ method: "cash", amount: dec(50) }, { method: "credit", amount: dec(100) }, { method: "credit", amount: dec(25) }];
  assert.equal((await settledDocumentAmount(s.db, actor.tenantId, "SALE", "legacy-sale", payments)).toFixed(2), "75.00");
  assert.equal((await settledDocumentAmount(s.db, actor.tenantId, "SALE", "another-sale", payments)).toFixed(2), "50.00");
});
test("one supplier payment covers multiple documents and explicit excess becomes an advance", async (t) => {
  const s = setup(t);
  const a = await createObligation(actor, "PAYABLE", doc("vendor-a", "20.00", "supplier-a"));
  const b = await createObligation(actor, "PAYABLE", doc("vendor-b", "30.00", "supplier-a"));
  const input = { ...payment("batch-vendor", "55.00"), partyId: "supplier-a", excessAsAdvance: true, allocations: [{ obligationId: a.id, amount: "20.00" }, { obligationId: b.id, amount: "30.00" }] };
  await collectOrPayBatch(actor, "PAYABLE", input); await collectOrPayBatch(actor, "PAYABLE", input);
  assert.equal(Number(s.rows("treasuryAdvance")[0].balance), 5);
  assert.ok(s.rows("treasuryObligation").every((r) => Number(r.balance) === 0));
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "945.00");
});
test("one bank line reconciles a receipt allocated across multiple documents", async (t) => {
  const s = setup(t), today = localDay();
  const a = await createObligation(actor, "RECEIVABLE", doc("group-a", "20.00"));
  const b = await createObligation(actor, "RECEIVABLE", doc("group-b", "30.00"));
  await collectOrPayBatch(actor, "RECEIVABLE", { ...payment("group-receipt", "50.00"), partyId: "customer-a", allocations: [{ obligationId: a.id, amount: "20.00" }, { obligationId: b.id, amount: "30.00" }] });
  s.seed("bankReconciliation", { id: "group-reconciliation", bankAccountId: "bank-a", periodStart: today, periodEnd: nextDay(today), statementOpeningBalance: dec(1000), statementClosingBalance: dec(1050), status: "DRAFT" });
  s.seed("bankStatementLine", { id: "group-line", bankAccountId: "bank-a", reconciliationId: "group-reconciliation", amount: dec(50), direction: "IN", date: new Date(), reference: "group-receipt" });
  const detail = await reconciliationDetail(actor.tenantId, "group-reconciliation", 1, 20);
  assert.equal(detail.items[0].candidates.length, 1);
  await confirmMatch(actor, { lineId: "group-line", movementId: detail.items[0].candidates[0].id });
  assert.equal((await completeReconciliation(actor, "group-reconciliation")).status, "COMPLETED");
  assert.equal(s.rows("treasuryMovement").length, 2, "allocations remain historical records, not extra receipts");
});
test("mixed-tenant allocation rolls back every document and money movement", async (t) => {
  const s = setup(t), a = await createObligation(actor, "RECEIVABLE", doc("batch-good", "20.00"));
  s.seed("treasuryObligation", { id: "foreign-doc", tenantId: "tenant-b", type: "RECEIVABLE", customerId: "customer-a", originalAmount: dec(20), balance: dec(20) });
  await assert.rejects(collectOrPayBatch(actor, "RECEIVABLE", { ...payment("bad-batch"), partyId: "customer-a", allocations: [{ obligationId: a.id, amount: "20.00" }, { obligationId: "foreign-doc", amount: "20.00" }] }));
  assert.equal(s.rows("treasuryMovement").length, 0); assert.equal(Number(s.rows("treasuryObligation")[0].balance), 20);
});
test("applied credit and its reversal preserve payment history without a second cash movement", async (t) => {
  const s = setup(t);
  await cashSession(actor, { action: "open", accountId: "cash-a" });
  s.seed("lightweightSale", { id: "sale-a", total: dec(50), status: "open", paymentStatus: "pending", customerId: "customer-a" });
  await s.db.lightweightCustomer.update({ where: { id: "customer-a" }, data: { balance: dec(50) } });
  const obligation = s.seed("treasuryObligation", { id: "sale-obligation", type: "RECEIVABLE", saleId: "sale-a", customerId: "customer-a", originalAmount: dec(50), balance: dec(50), paidAmount: dec(0) });
  const advance = await createAdvance(actor, "CUSTOMER", { ...payment("customer-advance", "30.00"), partyId: "customer-a" });
  const input = { obligationId: obligation.id, amount: "20.00", requestKey: "apply-advance" };
  const application = await applyAdvance(actor, advance.id, input);
  assert.equal(s.rows("lightweightPayment")[0].method, "advance");
  assert.equal(Number(s.rows("lightweightCustomer")[0].balance), 30);
  assert.equal(s.rows("treasuryMovement").length, 1);
  await reverseAdvanceApplication(actor, application.id, { reason: "Documento equivocado" });
  assert.equal(Number(s.rows("treasuryAdvance")[0].balance), 30);
  assert.equal(Number(s.rows("lightweightCustomer")[0].balance), 50);
  assert.ok(s.rows("lightweightPayment")[0].reversedAt);
  assert.equal(s.rows("treasuryMovement").length, 1);
});
test("evidenced supplier payment refund restores debt, keeping the original outflow", async (t) => {
  const s = setup(t), obligation = await createObligation(actor, "PAYABLE", doc("refund-vendor", "100.00", "supplier-a"));
  const original = await collectOrPay(actor, obligation.id, "PAYABLE", payment("vendor-pay"));
  await reverseObligationPayment(actor, original.id, { accountId: "bank-a", method: "transfer", reference: "returned-by-vendor", evidence: "receipt.pdf", reason: "Pago equivocado", date: new Date().toISOString() });
  assert.equal(s.rows("treasuryMovement").length, 2);
  assert.equal(Number(s.rows("treasuryObligation")[0].balance), 100);
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "1000.00");
});
test("pending bank movements leave balances and accounting untouched until evidenced confirmation", async (t) => {
  const s = setup(t, true);
  const move = await manualMovement(actor, "BANK", { ...payment("bank-pending", "15.00"), direction: "OUT", description: "Comisión pendiente", movementType: "BANK_FEE", status: "PENDING" });
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "1000.00"); assert.equal(s.rows("accountingJournalEntry").length, 0);
  const input = { date: new Date().toISOString(), reference: "BANK-FEE-1", evidence: "statement.pdf" };
  await confirmPendingBankMovement(actor, move.id, input); await confirmPendingBankMovement(actor, move.id, input);
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "985.00"); assert.equal(s.rows("accountingJournalEntry").length, 1);
  await assert.rejects(confirmPendingBankMovement(actor, move.id, { ...input, reference: "changed" }), /ya fue/);
});
test("a supplier refund received in another bank posts to the actual account", async (t) => {
  const s = setup(t, true), obligation = await createObligation(actor, "PAYABLE", doc("different-bank", "100.00", "supplier-a"));
  const original = await collectOrPay(actor, obligation.id, "PAYABLE", payment("different-bank-payment"));
  await reverseObligationPayment(actor, original.id, { accountId: "bank-b", method: "transfer", reference: "returned-to-other-bank", evidence: "bank-b-receipt.pdf", reason: "Proveedor devolvió al segundo banco", date: new Date().toISOString() });
  const reversal = s.rows("accountingJournalEntry").find((r) => r.sourceType === "REVERSAL");
  assert.ok(reversal);
  const lines = s.rows("accountingJournalLine").filter((r) => r.entryId === reversal.id);
  assert.ok(lines.some((r) => r.accountId === "ledger-bank-b" && Number(r.debit) === 40));
  assert.ok(lines.every((r) => r.accountId !== "ledger-bank-a"));
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-b")).toFixed(2), "40.00");
});
test("a transfer posts one balanced accounting entry across both assets", async (t) => {
  const s = setup(t, true);
  await transfer(actor, { fromAccountId: "bank-a", toAccountId: "bank-b", amount: "50.00", requestKey: "transfer-ledger", description: "Traspaso" });
  assert.equal(s.rows("accountingJournalEntry").length, 1); const lines = s.rows("accountingJournalLine");
  assert.equal(lines.length, 2); assert.equal(lines[0].accountId, "ledger-bank-b"); assert.equal(lines[1].accountId, "ledger-bank-a");
});
test("depositing cash in a bank moves both balances atomically and requires an open cash session", async (t) => {
  const s = setup(t);
  const input = { fromAccountId: "cash-a", toAccountId: "bank-a", amount: "20.00", requestKey: "cash-bank-deposit", description: "Depósito realizado", reference: "DEPOSIT-RECEIPT" };
  await assert.rejects(transfer(actor, input), /sesión/);
  assert.equal(s.rows("treasuryMovement").length, 0);
  await cashSession(actor, { action: "open", accountId: "cash-a" });
  await transfer(actor, input);
  assert.equal((await accountBalance(s.db, actor.tenantId, "cash-a")).toFixed(2), "80.00");
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "1020.00");
});
test("supplier advances settle payable debt and their reversal restores the available credit", async (t) => {
  const s = setup(t);
  const obligation = await createObligation(actor, "PAYABLE", doc("supplier-advance-document", "100.00", "supplier-a"));
  const advance = await createAdvance(actor, "SUPPLIER", { ...payment("supplier-advance", "30.00"), partyId: "supplier-a" });
  const application = await applyAdvance(actor, advance.id, { obligationId: obligation.id, amount: "25.00", requestKey: "supplier-application" });
  assert.equal(Number(s.rows("treasuryObligation")[0].balance), 75);
  await reverseAdvanceApplication(actor, application.id, { reason: "Aplicación al documento equivocado" });
  assert.equal(Number(s.rows("treasuryObligation")[0].balance), 100);
  assert.equal(Number(s.rows("treasuryAdvance")[0].balance), 30);
  assert.equal(s.rows("treasuryMovement").length, 1);
});
test("closed accounting period rolls back the movement and cash difference", async (t) => {
  const s = setup(t, true);
  const year = new Date().getUTCFullYear();

  s.seed("accountingPeriod", {
    status: "CLOSED",
    year,
    month: 0,
    startDate: new Date(Date.UTC(year, 0, 1)),
    endDate: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
  });
  await assert.rejects(manualMovement(actor, "BANK", { ...payment("closed-period", "10.00"), direction: "OUT", description: "Test" }), /cerrado/);
  assert.equal(s.rows("treasuryMovement").length, 0); assert.equal(s.rows("accountingJournalEntry").length, 0);
});
test("new sale accrual is balanced and separate from its money collection", async (t) => {
  const s = setup(t, true);
  s.seed("lightweightSale", { id: "sale-ledger", status: "paid", total: dec(100), taxTotal: dec(0), items: [{ total: dec(100), taxAmount: dec(0), product: {} }] });
  await s.db.$transaction((tx) => postSaleJournal(tx, actor, "sale-ledger"));
  await s.db.$transaction((tx) => postSaleJournal(tx, actor, "sale-ledger"));
  assert.equal(s.rows("accountingJournalEntry").length, 1); assert.equal(Number(s.rows("accountingJournalEntry")[0].totalDebit), 100);
});
test("card capture does not credit the bank; settlement records net and commission once", async (t) => {
  const s = setup(t, true), card = await createCardCollection(actor, { accountId: "card-a", amount: "100.00", requestKey: "card-capture", reference: "voucher" });
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "1000.00");
  await settleCard(actor, card.id, { bankAccountId: "bank-a", evidence: "settlement.pdf", reference: "settled" });
  assert.equal((await accountBalance(s.db, actor.tenantId, "bank-a")).toFixed(2), "1097.00"); assert.equal((await accountBalance(s.db, actor.tenantId, "card-a")).toFixed(2), "0.00");
  assert.equal(s.rows("accountingJournalEntry").length, 3);
});
test("statement reports overdue debt and available credit and refuses another tenant", async (t) => {
  setup(t); await createObligation(actor, "RECEIVABLE", doc("statement"));
  const statement = await partyStatement(actor, "CUSTOMER", "customer-a", new URLSearchParams());
  assert.equal(Number(statement.overdue), 100); assert.equal(statement.documents.length, 1);
  await assert.rejects(partyStatement({ ...actor, tenantId: "tenant-b" }, "CUSTOMER", "customer-a", new URLSearchParams()));
});
test("treasury HTTP denies insufficient permissions before reading or writing", async () => {
  const response = await treasuryApi(new NextRequest("http://localhost/api/treasury/cash/movements", { method: "POST", body: "{}" }), "cash/movements", { authorize: async () => actor, permit: async () => false });
  assert.equal(response.status, 403);
});
test("client retries unknown responses with the same key and starts a new key after success", async () => {
  const keys: string[] = []; let calls = 0;
  const request = createFinancialRequest(async (_url, input) => { keys.push(JSON.parse(String(input?.body)).requestKey); if (++calls === 1) throw new Error("Connection interrupted"); return Response.json({ ok: true }); });
  const input = { method: "POST", body: JSON.stringify({ amount: "10.00" }) };
  await assert.rejects(request("/financial", input)); await request("/financial", input); await request("/financial", input);
  assert.equal(keys[0], keys[1]); assert.notEqual(keys[1], keys[2]);
  assert.throws(() => amount("NaN"));
});
