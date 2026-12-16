import "@/lib/security/server-only";
import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import { appendMovement } from "./accounts";
import { audit, financialTransaction, lock, type Actor, type Tx } from "./db";
import { amount, choice, date, dec, id, text, TreasuryError } from "./domain";

async function ledgerAccount(tx: Tx, tenantId: string, accountId: string, root: "ASSET" | "LIABILITY" | "COST_EXPENSE") {
  const account = await tx.accountingAccount.findFirst({
    where: { id: accountId, tenantId, rootType: root, active: true, allowsPosting: true, isGroup: false },
  });
  if (!account) throw new TreasuryError("Cuenta contable incompatible o ajena a esta empresa.", 409);
  return account;
}

async function refundJournal(tx: Tx, actor: Actor, input: {
  sourceId: string; amount: Prisma.Decimal; date: Date; debitAccountId: string; creditAccountId: string; description: string;
}) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.tenantId}), hashtext('accounting-journal-number'))::text`;

  if (input.debitAccountId === input.creditAccountId) throw new TreasuryError("Las cuentas contables deben ser distintas.");
  if (await tx.accountingPeriod.findFirst({ where: {
    tenantId: actor.tenantId, status: { in: ["CLOSED", "LOCKED"] },
    year: input.date.getUTCFullYear(),
    month: { in: [0, input.date.getUTCMonth() + 1] },
  } })) throw new TreasuryError("El período contable está cerrado.", 409);
  const entry = await tx.accountingJournalEntry.create({ data: {
    tenantId: actor.tenantId, number: `ADJDEV-${input.sourceId}`, date: input.date,
    description: input.description, sourceType: "TREASURY", sourceId: input.sourceId,
    status: "POSTED", totalDebit: input.amount, totalCredit: input.amount,
    createdByUserId: actor.userId, postedByUserId: actor.userId, postedAt: new Date(),
  } });
  await tx.accountingJournalLine.createMany({ data: [
    { tenantId: actor.tenantId, entryId: entry.id, accountId: input.debitAccountId, debit: input.amount, credit: dec(0), reference: input.sourceId },
    { tenantId: actor.tenantId, entryId: entry.id, accountId: input.creditAccountId, debit: dec(0), credit: input.amount, reference: input.sourceId },
  ] });
  return entry;
}

/** Caller owns the sale lock and cancellation transaction. Never records a money outflow. */
export async function createSaleRefundObligation(tx: Tx, actor: Actor, saleId: string) {
  const sale = await tx.lightweightSale.findFirst({ where: { id: saleId, tenantId: actor.tenantId }, include: { payments: true } });
  if (!sale) throw new TreasuryError("Venta no encontrada.", 404);
  const existing = await tx.saleRefundObligation.findFirst({ where: { tenantId: actor.tenantId, saleId } });
  if (existing) return existing;
  const payments = sale.payments.filter((p) => !p.reversedAt && p.method !== "credit" && p.method !== "advance" && p.amount.gt(0));
  const collectedAmount = payments.reduce((sum, p) => sum.plus(p.amount), dec(0));
  if (collectedAmount.isZero()) return null;
  if (collectedAmount.gt(sale.total)) throw new TreasuryError("Los cobros históricos superan el total; concilie antes de anular.", 409);
  const receivable = await tx.treasuryObligation.findFirst({ where: { tenantId: actor.tenantId, saleId } });
  if (payments.some((p) => p.method === "check") || (receivable && (
    await tx.advanceApplication.count({ where: { tenantId: actor.tenantId, obligationId: receivable.id, reversedAt: null } }) ||
    await tx.postdatedCheck.count({ where: { tenantId: actor.tenantId, obligationId: receivable.id, status: { not: "CANCELLED" } } })
  ))) throw new TreasuryError("Los anticipos o cheques requieren conciliación del cobro efectivo antes de devolver.", 409);
  const cards = await tx.cardTransaction.findMany({ where: { tenantId: actor.tenantId, saleId } });
  if (cards.some((c) => c.status !== "SETTLED"))
    throw new TreasuryError("Las tarjetas deben estar acreditadas y conciliadas antes de registrar la obligación de devolución.", 409);
  for (const payment of payments) {
    if (["card", "credit_card", "debit_card"].includes(payment.method) &&
        !cards.some((c) => c.sourceId === payment.id && c.status === "SETTLED" && c.grossAmount.eq(payment.amount)))
      throw new TreasuryError("El pago con tarjeta no tiene acreditación SETTLED vinculada y conciliada.", 409);
    const movement = await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, salePaymentId: payment.id }, include: { reversal: true } });
    if (movement && (movement.reversal || !["CONFIRMED", "RECONCILED"].includes(movement.status) || movement.direction !== "IN" || !movement.amount.eq(payment.amount)))
      throw new TreasuryError("El cobro original ya fue revertido o no está disponible para devolución.", 409);
  }
  let liabilityAccountId: string | null = null;
  let recognitionJournalEntryId: string | null = null;
  const postedSale = await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "SALE", sourceId: saleId, status: "POSTED" }, include: { lines: true } });
  const obligationId = randomUUID();
  if (postedSale) {
    const mappings = await tx.accountingAccountMapping.findMany({ where: { tenantId: actor.tenantId, key: { in: ["CUSTOMER_RECEIVABLE_LOCAL", "CUSTOMER_ADVANCE_LOCAL"] } } });
    const receivableAccountId = mappings.find((m) => m.key === "CUSTOMER_RECEIVABLE_LOCAL")?.accountId;
    liabilityAccountId = mappings.find((m) => m.key === "CUSTOMER_ADVANCE_LOCAL")?.accountId ?? null;
    if (!liabilityAccountId) throw new TreasuryError("Configure cuentas de clientes y anticipos para reconocer la devolución pendiente.", 409);
    const originalDebits = new Map<string, Prisma.Decimal>();
    for (const line of postedSale.lines) {
      originalDebits.set(line.accountId, (originalDebits.get(line.accountId) ?? dec(0)).plus(line.debit).minus(line.credit));
    }
    let reclassificationAccountId = receivableAccountId;
    if (!reclassificationAccountId || (originalDebits.get(reclassificationAccountId) ?? dec(0)).lt(collectedAmount)) {
      // A sale posted directly to cash/bank needs that same asset restored after
      // the full sale reversal. Do not invent a customer receivable.
      const originalAssets = await tx.accountingAccount.findMany({ where: {
        tenantId: actor.tenantId, rootType: "ASSET", active: true, allowsPosting: true, isGroup: false,
        id: { in: [...originalDebits.entries()].filter(([, value]) => value.gt(0)).map(([accountId]) => accountId) },
      } });
      if (originalAssets.length !== 1 || (originalDebits.get(originalAssets[0].id) ?? dec(0)).lt(collectedAmount))
        throw new TreasuryError("El asiento original tiene contrapartidas ambiguas; concilie las cuentas antes de anular.", 409);
      reclassificationAccountId = originalAssets[0].id;
    }
    await ledgerAccount(tx, actor.tenantId, reclassificationAccountId, "ASSET");
    await ledgerAccount(tx, actor.tenantId, liabilityAccountId, "LIABILITY");
    recognitionJournalEntryId = (await refundJournal(tx, actor, {
      sourceId: obligationId, amount: collectedAmount, date: new Date(), debitAccountId: reclassificationAccountId,
      creditAccountId: liabilityAccountId, description: `Obligación pendiente de devolución de venta ${saleId}; sin salida de dinero`,
    })).id;
  }
  const result = await tx.saleRefundObligation.create({ data: {
    id: obligationId, tenantId: actor.tenantId, saleId, collectedAmount, refundedAmount: dec(0),
    liabilityAccountId, recognitionJournalEntryId, createdByUserId: actor.userId,
  } });
  await audit(tx, actor, "refund_obligation_created", "SaleRefundObligation", result.id, { saleId, collectedAmount: collectedAmount.toFixed(2), accountingRecognition: recognitionJournalEntryId !== null });
  return result;
}

export async function getSaleRefunds(actor: Actor, saleId: string) {
  await requireTenantOperationalAccess(actor.tenantId);
  const sale = await getPrismaClient().lightweightSale.findFirst({ where: { id: saleId, tenantId: actor.tenantId }, select: { id: true, payments: true } });
  if (!sale) throw new TreasuryError("Venta no encontrada.", 404);
  const obligation = await getPrismaClient().saleRefundObligation.findFirst({ where: { tenantId: actor.tenantId, saleId }, include: { refunds: { orderBy: { recordedAt: "asc" } } } });
  return obligation ? { ...obligation, payments: sale.payments.filter((p) => !p.reversedAt && !["credit", "advance"].includes(p.method) && p.amount.gt(0)), balance: obligation.collectedAmount.minus(obligation.refundedAmount), refundStatus: obligation.refundedAmount.eq(obligation.collectedAmount) ? "REFUNDED" : obligation.refundedAmount.gt(0) ? "PARTIAL" : "PENDING" } : null;
}

export async function recordSaleRefund(actor: Actor, saleId: string, input: Record<string, unknown>) {
  await requireTenantOperationalAccess(actor.tenantId);
  const value = amount(input.amount), method = choice(input.method, ["cash", "transfer", "card"] as const);
  const requestKey = id(input.requestKey), salePaymentId = id(input.salePaymentId), accountId = id(input.accountId);
  const ledgerAccountId = id(input.ledgerAccountId), reference = text(input.reference, "Referencia", true, 200)!;
  const evidence = text(input.evidence, "Evidencia", true, 2000)!;
  const paidAt = date(input.paidAt);
  if (paidAt > new Date()) throw new TreasuryError("La devolución efectiva no puede tener fecha futura.");
  const expenseAccountId = input.expenseAccountId ? id(input.expenseAccountId) : null;
  const fingerprint = createHash("sha256").update(JSON.stringify({ saleId, salePaymentId, amount: value.toFixed(2), method, reference, evidence, paidAt: paidAt.toISOString(), accountId, ledgerAccountId, expenseAccountId })).digest("hex");
  return financialTransaction(async (tx) => {
    await lock(tx, "LightweightSale", actor.tenantId, [saleId]);
    const existing = await tx.saleRefund.findFirst({ where: { tenantId: actor.tenantId, requestKey } });
    if (existing) {
      if (existing.requestFingerprint !== fingerprint) throw new TreasuryError("La clave de devolución ya se usó con otros datos.", 409);
      return existing;
    }
    const sale = await tx.lightweightSale.findFirst({ where: { id: saleId, tenantId: actor.tenantId }, include: { payments: true } });
    const debt = await tx.saleRefundObligation.findFirst({ where: { tenantId: actor.tenantId, saleId } });
    if (!sale || sale.status !== "canceled" || !debt) throw new TreasuryError("La venta no tiene una devolución pendiente registrada.", 409);
    const payment = sale.payments.find((p) => p.id === salePaymentId && !p.reversedAt && p.method !== "credit" && p.method !== "advance" && p.amount.gt(0));
    if (!payment || paidAt < payment.createdAt) throw new TreasuryError("Cobro original o fecha de devolución inválidos.");
    const refunded = await tx.saleRefund.aggregate({ where: { tenantId: actor.tenantId, salePaymentId }, _sum: { amount: true } });
    if (value.plus(refunded._sum.amount ?? 0).gt(payment.amount) || debt.refundedAmount.plus(value).gt(debt.collectedAmount))
      throw new TreasuryError("La devolución supera el importe efectivamente cobrado pendiente de devolución.", 409);
    if (await tx.saleRefund.findFirst({ where: { tenantId: actor.tenantId, method, reference } }))
      throw new TreasuryError("Esta referencia de devolución ya está registrada.", 409);
    const account = await tx.treasuryAccount.findFirst({ where: { id: accountId, tenantId: actor.tenantId, active: true, type: method === "cash" ? "CASH" : "BANK" } });
    if (!account) throw new TreasuryError("Cuenta de salida incompatible con el método de devolución.");
    if (account.accountingAccountId && account.accountingAccountId !== ledgerAccountId) throw new TreasuryError("La cuenta contable no coincide con la cuenta de salida configurada.", 409);
    await ledgerAccount(tx, actor.tenantId, ledgerAccountId, "ASSET");
    const debitAccountId = debt.liabilityAccountId ?? expenseAccountId;
    if (!debitAccountId) throw new TreasuryError("Venta sin asiento original: seleccione la cuenta de gasto para contabilizar la devolución efectiva.", 409);
    await ledgerAccount(tx, actor.tenantId, debitAccountId, debt.liabilityAccountId ? "LIABILITY" : "COST_EXPENSE");
    const original = await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, salePaymentId }, include: { reversal: true } });
    if (original && (original.reversal || !["CONFIRMED", "RECONCILED"].includes(original.status) || original.direction !== "IN" || !original.amount.eq(payment.amount)))
      throw new TreasuryError("El cobro original no está disponible para devolución.", 409);
    if (["card", "credit_card", "debit_card"].includes(payment.method)) {
      const card = await tx.cardTransaction.findFirst({ where: { tenantId: actor.tenantId, saleId, sourceId: payment.id, status: "SETTLED" } });
      if (!card || !card.grossAmount.eq(payment.amount)) throw new TreasuryError("La tarjeta no tiene una acreditación válida para este cobro.", 409);
    }
    const refundId = randomUUID();
    const movement = await appendMovement(tx, actor, { accountId, amount: value, date: paidAt, description: `Devolución efectiva de venta ${saleId}`, reference, direction: "OUT", movementType: "SALE_REFUND", sourceType: "SALE_REFUND", sourceId: refundId });
    const journal = await refundJournal(tx, actor, { sourceId: refundId, amount: value, date: paidAt, debitAccountId, creditAccountId: ledgerAccountId, description: `Devolución efectiva de venta ${saleId}: ${reference}` });
    const refund = await tx.saleRefund.create({ data: {
      id: refundId, tenantId: actor.tenantId, obligationId: debt.id, saleId, salePaymentId,
      originalMovementId: original?.id, originalSessionId: original?.cashSessionId,
      movementId: movement.id, journalEntryId: journal.id, amount: value, method, reference,
      evidence, paidAt, responsibleUserId: actor.userId, requestKey, requestFingerprint: fingerprint,
    } });
    await tx.saleRefundObligation.update({ where: { id: debt.id, tenantId: actor.tenantId }, data: { refundedAmount: { increment: value } } });
    await audit(tx, actor, "sale_refund_recorded", "SaleRefund", refund.id, { saleId, salePaymentId, originalMovementId: original?.id ?? null, originalSessionId: original?.cashSessionId ?? null, currentSessionId: movement.cashSessionId, evidence, reference });
    return refund;
  });
}
