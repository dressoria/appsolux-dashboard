import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { Prisma } from "@prisma/client";
import { appendMovement, cashSession, manualMovement, reverseManualMovement, transfer } from "./accounts";
import { accountBalance } from "./db";
import { treasuryStore } from "./test-store";

const actor = { tenantId: "cash-tenant", userId: "cash-operator" };
const decimal = (value: Prisma.Decimal.Value) => new Prisma.Decimal(value);
function setup(t: TestContext) {
  const store = treasuryStore(t);
  store.seed("treasuryAccount", { id: "cash", tenantId: actor.tenantId, type: "CASH", name: "Caja", openingBalance: decimal(100) });
  store.seed("treasuryAccount", { id: "bank", tenantId: actor.tenantId, type: "BANK", openingBalance: decimal(500) });
  store.seed("treasuryAccount", { id: "other-bank", tenantId: actor.tenantId, type: "BANK", openingBalance: decimal(0) });
  return store;
}
const entry = (overrides: Record<string, unknown> = {}) => ({ accountId: "cash", direction: "IN", amount: "10.00", description: "Cobro manual verificado", reference: "Comprobante-1", requestKey: "manual-request", ...overrides });
const close = (sessionId: string, overrides: Record<string, unknown> = {}) => ({ action: "close", accountId: "cash", sessionId, countedAmount: "100.00", ...overrides });

test("opening uses actual ledger balance and records the authenticated actor", async (t) => {
  const store = setup(t);
  const session = await cashSession(actor, { action: "open", accountId: "cash", openingAmount: "99999" });
  assert.equal(session.openingAmount.toFixed(2), "100.00");
  assert.equal(session.openedByUserId, actor.userId);
  assert.equal(session.tenantId, actor.tenantId);
  assert.equal(store.rows("treasuryMovement").length, 0);
});

test("two concurrent openings produce exactly one open session", async (t) => {
  const store = setup(t);
  const results = await Promise.allSettled([cashSession(actor, { action: "open", accountId: "cash" }), cashSession(actor, { action: "open", accountId: "cash" })]);
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal(store.rows("cashSession").length, 1);
});

test("cash shortage preserves the theoretical closing snapshot and carries physical counted balance forward", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  await manualMovement(actor, "CASH", entry({ amount: "20.10" }));
  await manualMovement(actor, "CASH", entry({ direction: "OUT", amount: "10.05", requestKey: "out-request" }));
  const closed = await cashSession(actor, close(opened.id, { countedAmount: "109.00", reason: "Faltante confirmado en arqueo físico" }));
  assert.equal(closed.expectedClosingAmount?.toFixed(2), "110.05");
  assert.equal(closed.countedClosingAmount?.toFixed(2), "109.00");
  assert.equal(closed.differenceAmount?.toFixed(2), "-1.05");
  assert.equal((await accountBalance(store.db, actor.tenantId, "cash")).toFixed(2), "109.00");
  const adjustment = store.rows("treasuryMovement").find((row) => row.movementType === "ADJUSTMENT");
  assert.equal(Number(adjustment?.amount), 1.05);
  assert.equal(adjustment?.direction, "OUT");
  assert.equal(adjustment?.cashSessionId, opened.id);
  assert.equal(adjustment?.createdByUserId, actor.userId);
  const snapshots = store.rows("cashClosing");
  const reopened = await cashSession(actor, { action: "open", accountId: "cash" });
  assert.equal(reopened.openingAmount.toFixed(2), "109.00");
  assert.deepEqual(store.rows("cashClosing"), snapshots);
});

test("physical surplus generates one explicit counted adjustment without changing earlier snapshots", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  const closed = await cashSession(actor, close(opened.id, { countedAmount: "105.00", notes: "Sobrante verificado" }));
  assert.equal(closed.differenceAmount?.toFixed(2), "5.00");
  assert.equal((await accountBalance(store.db, actor.tenantId, "cash")).toFixed(2), "105.00");
  assert.equal(store.rows("treasuryMovement")[0].direction, "IN");
  assert.match(String(store.rows("treasuryMovement")[0].sourceId), /^cash-count:/);
});

test("difference requires a reason and invalid closing rolls back entirely", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  await assert.rejects(cashSession(actor, close(opened.id, { countedAmount: "99.00" })), /motivo/);
  assert.equal(store.rows("cashSession")[0].status, "OPEN");
  assert.equal(store.rows("cashClosing").length, 0);
  assert.equal(store.rows("treasuryMovement").length, 0);
});

test("closing requires the exact session and refuses a foreign tenant or account", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  await assert.rejects(cashSession(actor, { action: "close", accountId: "cash", countedAmount: "100" }), /Identificador/);
  await assert.rejects(cashSession(actor, close("foreign-session")), /sesión/);
  await assert.rejects(cashSession({ tenantId: "other-tenant", userId: "foreign" }, close(opened.id)), /encontrado/);
  assert.equal(store.rows("cashClosing").length, 0);
});

test("exact closing replay remains idempotent after another session has opened", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  const closed = await cashSession(actor, close(opened.id));
  const next = await cashSession(actor, { action: "open", accountId: "cash" });
  const replay = await cashSession(actor, close(opened.id));
  assert.equal(replay.id, closed.id);
  assert.equal(store.rows("cashClosing").length, 1);
  assert.equal(store.rows("cashSession").find((row) => row.id === next.id)?.status, "OPEN");
  await assert.rejects(cashSession(actor, close(opened.id, { countedAmount: "99", reason: "Editar historia" })), /ya está cerrada/);
});

test("two concurrent closing requests write one immutable snapshot", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  const results = await Promise.all([cashSession(actor, close(opened.id)), cashSession(actor, close(opened.id))]);
  assert.equal(results[0].id, results[1].id);
  assert.equal(store.rows("cashClosing").length, 1);
});

test("cash movements after closing are rejected and cannot rewrite the closed session", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  await cashSession(actor, close(opened.id));
  const snapshot = store.rows("cashClosing");
  await assert.rejects(manualMovement(actor, "CASH", entry()), /sesión abierta/);
  assert.deepEqual(store.rows("cashClosing"), snapshot);
  assert.equal(store.rows("treasuryMovement").length, 0);
});

test("manual request retries return the same movement and reject changed payloads", async (t) => {
  const store = setup(t);
  await cashSession(actor, { action: "open", accountId: "cash" });
  const first = await manualMovement(actor, "CASH", entry());
  assert.equal((await manualMovement(actor, "CASH", entry())).id, first.id);
  for (const changed of [{ amount: "11" }, { direction: "OUT" }, { description: "Otro concepto" }, { reference: "Otro comprobante" }, { date: new Date().toISOString() }]) {
    await assert.rejects(manualMovement(actor, "CASH", entry(changed)), /clave/);
  }
  assert.equal(store.rows("treasuryMovement").length, 1);
});

test("simultaneous duplicate manual requests create one movement", async (t) => {
  const store = setup(t);
  await cashSession(actor, { action: "open", accountId: "cash" });
  const results = await Promise.all([manualMovement(actor, "CASH", entry()), manualMovement(actor, "CASH", entry())]);
  assert.equal(results[0].id, results[1].id);
  assert.equal(store.rows("treasuryMovement").length, 1);
});

test("manual entries reject invalid monetary precision and unavailable cash funds", async (t) => {
  const store = setup(t);
  await cashSession(actor, { action: "open", accountId: "cash" });
  for (const value of ["0", "-1", "1.001", "NaN", "Infinity"])
    await assert.rejects(manualMovement(actor, "CASH", entry({ amount: value })));
  await assert.rejects(manualMovement(actor, "CASH", entry({ direction: "OUT", amount: "100.01" })), /insuficiente/);
  assert.equal(store.rows("treasuryMovement").length, 0);
});

test("internal movement precision and date are validated before any write", async (t) => {
  const store = setup(t);
  const base = { accountId: "bank", direction: "IN" as const, movementType: "BANK_DEPOSIT" as const, amount: decimal("1.001"), date: new Date(), description: "Invalid", sourceType: "MANUAL" as const, sourceId: "invalid" };
  await assert.rejects(store.db.$transaction((tx) => appendMovement(tx, actor, base)), /Monto/);
  await assert.rejects(store.db.$transaction((tx) => appendMovement(tx, actor, { ...base, amount: decimal(1), date: new Date("invalid") })), /Fecha/);
  assert.equal(store.rows("treasuryMovement").length, 0);
});

test("bank transfer replay validates the complete request instead of silently reusing its key", async (t) => {
  const store = setup(t);
  const body = { fromAccountId: "bank", toAccountId: "other-bank", amount: "30", reference: "Deposit-REF", requestKey: "transfer-key" };
  const first = await transfer(actor, body);
  assert.deepEqual((await transfer(actor, body)).map((row) => row.id), first.map((row) => row.id));
  await assert.rejects(transfer(actor, { ...body, amount: "31" }), /clave/);
  await assert.rejects(transfer(actor, { ...body, reference: "Changed-ref" }), /clave/);
  assert.equal(store.rows("treasuryMovement").length, 2);
});

test("reversal of a historical cash entry uses the current open session and preserves the old close", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  const incoming = await manualMovement(actor, "CASH", entry());
  await cashSession(actor, close(opened.id, { countedAmount: "110" }));
  const snapshot = store.rows("cashClosing");
  const current = await cashSession(actor, { action: "open", accountId: "cash" });
  const reversed = await reverseManualMovement(actor, { id: incoming.id, reason: "Cobro manual duplicado verificado" });
  assert.equal(reversed.cashSessionId, current.id);
  assert.equal((await reverseManualMovement(actor, { id: incoming.id, reason: "Reintento" })).id, reversed.id);
  assert.deepEqual(store.rows("cashClosing"), snapshot);
  assert.equal((await accountBalance(store.db, actor.tenantId, "cash")).toFixed(2), "100.00");
});

test("snapshot failure rolls back its counted adjustment and leaves the session open", async (t) => {
  const store = setup(t);
  const opened = await cashSession(actor, { action: "open", accountId: "cash" });
  store.failAfter("cashClosing", 0);
  await assert.rejects(cashSession(actor, close(opened.id, { countedAmount: "95", reason: "Faltante verificado" })), /INJECTED_FAILURE/);
  assert.equal(store.rows("cashSession")[0].status, "OPEN");
  assert.equal(store.rows("treasuryMovement").length, 0);
  assert.equal((await accountBalance(store.db, actor.tenantId, "cash")).toFixed(2), "100.00");
});
