import "@/lib/security/server-only";
import { postAdvanceApplicationJournal, reverseAdvanceApplicationJournal } from "./accounting";
import { createHash, randomUUID } from "node:crypto";
import type {
  TreasuryObligation,
  TreasuryObligationType,
  LightweightPaymentMethod,
} from "@prisma/client";
import { appendMovement } from "./accounts";
import { captureCard } from "./cards";
import { getPrismaClient } from "@/lib/db/prisma";
import { settledDocumentAmount } from "@/lib/core/sale-payment-validation";
import {
  audit,
  financialTransaction,
  lock,
  lockObligation,
  party,
  type Actor,
  type Tx,
} from "./db";
import {
  amount,
  choice,
  date,
  dec,
  id,
  obligationState,
  localDay,
  nextDay,
  pageParams,
  text,
  TreasuryError,
} from "./domain";

const fingerprint = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");
const requestId = (tenantId: string, key: string) => fingerprint([tenantId, key]);
function sameRequest(expected: unknown, received: unknown) {
  if (JSON.stringify(expected) !== JSON.stringify(received))
    throw new TreasuryError("La referencia ya se utilizó con otros datos.", 409);
}

function paymentInput(input: Record<string, unknown>) {
  return {
    requestKey: id(input.requestKey), accountId: id(input.accountId),
    method: choice(input.method, ["cash", "transfer", "card", "credit_card", "debit_card"] as const),
    value: amount(input.amount), at: input.date ? date(input.date) : new Date(),
    reference: text(input.reference, "Referencia", false),
  };
}

async function paymentAccount(tx: Tx, actor: Actor, input: ReturnType<typeof paymentInput>, type: TreasuryObligationType) {
  const account = await tx.treasuryAccount.findFirst({ where: {
    id: input.accountId, tenantId: actor.tenantId, active: true,
    type: input.method === "cash" ? "CASH" : input.method === "transfer" ? "BANK" : "CARD",
  } });
  if (!account || (type === "PAYABLE" && !["cash", "transfer"].includes(input.method)))
    throw new TreasuryError("Selecciona una cuenta válida para el método. Los canales de tarjeta representan cobros, no tarjetas de crédito para gastos.");
  return account;
}

export async function createObligation(
  actor: Actor,
  type: TreasuryObligationType,
  input: Record<string, unknown>,
) {
  return financialTransaction(async (tx) => {
    const partyId = id(input.partyId);
    await party(
      tx,
      actor.tenantId,
      type === "RECEIVABLE" ? "CUSTOMER" : "SUPPLIER",
      partyId,
    );
    const original = amount(input.originalAmount),
      balance = amount(input.balance ?? input.originalAmount, true);
    if (balance.gt(original))
      throw new TreasuryError("El saldo supera el valor original.");
    const issueDate = date(input.issueDate),
      dueDate = date(input.dueDate);
    if (dueDate < issueDate)
      throw new TreasuryError("El vencimiento es anterior a la emisión.");
    const externalReference = `manual:${id(input.requestKey)}`;
    const requestFingerprint = fingerprint({ type, partyId, original: original.toFixed(2), balance: balance.toFixed(2), issueDate, dueDate,
      documentNumber: text(input.documentNumber, "Documento", false), notes: text(input.notes, "Notas", false, 2000) });
    const existing = await tx.treasuryObligation.findFirst({ where: { tenantId: actor.tenantId, type, externalReference } });
    if (existing) {
      const record = await tx.auditLog.findFirst({ where: { tenantId: actor.tenantId, entityType: "TreasuryObligation", entityId: existing.id, action: "treasury.obligation_created" } });
      if (!record || (record.metadata as { requestFingerprint?: string } | null)?.requestFingerprint !== requestFingerprint)
        throw new TreasuryError("La referencia de obligación ya está registrada con otros datos o requiere conciliación.", 409);
      return existing;
    }
    const obligation = await tx.treasuryObligation.create({
      data: {
        tenantId: actor.tenantId,
        type,
        customerId: type === "RECEIVABLE" ? partyId : null,
        supplierId: type === "PAYABLE" ? partyId : null,
        documentNumber: text(input.documentNumber, "Documento", false),
        documentType: "OPENING_OBLIGATION",
        issueDate,
        dueDate,
        originalAmount: original,
        paidAmount: original.minus(balance),
        ...obligationState(original, original.minus(balance), dueDate),
        externalReference,
        notes: text(input.notes, "Notas", false, 2000),
        createdByUserId: actor.userId,
      },
    });
    await audit(
      tx,
      actor,
      "obligation_created",
      "TreasuryObligation",
      obligation.id,
      { requestFingerprint },
    );
    return obligation;
  });
}

// Existing sale/purchase payment rows remain the only commercial payment record.
// Advances create an explicit advance-method application, with no new money.
export async function recordObligationPayment(
  tx: Tx,
  actor: Actor,
  obligation: TreasuryObligation,
  value: ReturnType<typeof amount>,
  method: LightweightPaymentMethod,
  paymentDate: Date,
  reference?: string | null,
  accountId?: string,
) {
  if (
    obligation.status === "CANCELLED" ||
    obligation.balance.lt(value) ||
    value.lte(0)
  )
    throw new TreasuryError(
      "El pago supera el saldo pendiente o la obligación está cancelada.",
    );
  const nextPaid = obligation.paidAmount.plus(value);
  let salePaymentId: string | undefined, purchasePaymentId: string | undefined;
  if (obligation.saleId) {
    // Serialize against legacy addSalePayment too, via the same sale row lock.
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT "id" FROM "LightweightSale" WHERE "id"=${obligation.saleId} AND "tenantId"=${actor.tenantId} FOR UPDATE`;
    if (!rows.length) throw new TreasuryError("Venta no disponible.");
    const sale = await tx.lightweightSale.findFirst({
      where: { id: obligation.saleId, tenantId: actor.tenantId },
      include: { payments: true },
    });
    if (!sale || sale.status === "canceled")
      throw new TreasuryError("Venta cancelada o no disponible.");
    const paid = await settledDocumentAmount(tx, actor.tenantId, "SALE", sale.id, sale.payments);
    if (sale.total.minus(paid).lt(value))
      throw new TreasuryError(
        "El saldo de la venta cambió. Actualiza la cartera.",
        409,
      );
    const payment = await tx.lightweightPayment.create({
      data: { saleId: sale.id, method, amount: value, createdAt: paymentDate, treasuryAccountId: accountId, referenceNumber: reference },
    });
    salePaymentId = payment.id;
    const paymentStatus = paid.plus(value).eq(sale.total) ? "paid" : "partial";
    await tx.lightweightSale.update({
      where: { id: sale.id },
      data: {
        paymentStatus,
        status: paymentStatus === "paid" ? "paid" : "open",
      },
    });
    if (sale.customerId)
      await tx.lightweightCustomer.updateMany({
        where: { id: sale.customerId, tenantId: actor.tenantId },
        data: { balance: { decrement: value } },
      });
  }
  if (obligation.purchaseDocumentId) {
    const purchase = await tx.purchaseDocument.findFirst({
      where: {
        id: obligation.purchaseDocumentId,
        tenantId: actor.tenantId,
        status: { in: ["REGISTERED", "AUTHORIZED"] },
      },
      include: { payments: true },
    });
    if (!purchase) throw new TreasuryError("Compra no disponible.");
    const paid = await settledDocumentAmount(tx, actor.tenantId, "PURCHASE", purchase.id, purchase.payments);
    if (purchase.total.minus(paid).lt(value))
      throw new TreasuryError("El saldo de la compra cambió.", 409);
    const payment = await tx.purchasePayment.create({
      data: {
        purchaseDocumentId: purchase.id,
        method,
        amount: value,
        paidAt: paymentDate,
        notes: reference,
      },
    });
    purchasePaymentId = payment.id;
  }
  const updated = await tx.treasuryObligation.update({
    where: { id: obligation.id },
    data: {
      paidAmount: nextPaid,
      ...obligationState(
        obligation.originalAmount,
        nextPaid,
        obligation.dueDate,
      ),
    },
  });
  return { obligation: updated, salePaymentId, purchasePaymentId };
}

async function collectWithin(
  tx: Tx, actor: Actor, obligationId: string, type: TreasuryObligationType,
  input: Record<string, unknown>,
) {
  const payment = paymentInput(input);
  await lockObligation(tx, actor.tenantId, obligationId);
  const obligation = await tx.treasuryObligation.findFirst({ where: { id: obligationId, tenantId: actor.tenantId, type } });
  if (!obligation) throw new TreasuryError("Obligación no disponible.", 404);
  const existing = await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, sourceType: "OBLIGATION", sourceId: payment.requestKey } });
  if (existing) {
    const isCard = !["cash", "transfer"].includes(payment.method);
    sameRequest([obligationId, payment.accountId, payment.value.toFixed(2), payment.reference,
      type === "RECEIVABLE" ? "IN" : "OUT", isCard ? "CARD_COLLECTION" : type === "RECEIVABLE" ? "SALE_COLLECTION" : "PURCHASE_PAYMENT"],
    [existing.obligationId, existing.accountId, existing.amount.toFixed(2), existing.reference, existing.direction, existing.movementType]);
    if (input.date && existing.date.getTime() !== payment.at.getTime()) throw new TreasuryError("La referencia ya se utilizó con otra fecha.", 409);
    if (isCard) {
      const card = await tx.cardTransaction.findFirst({ where: { tenantId: actor.tenantId, sourceId: payment.requestKey, obligationId } });
      if (!card) throw new TreasuryError("El cobro histórico requiere conciliación.", 409);
      return card;
    }
    return existing;
  }
  await paymentAccount(tx, actor, payment, type);
  const result = await recordObligationPayment(tx, actor, obligation, payment.value, payment.method, payment.at, payment.reference, payment.accountId);
  if (!["cash", "transfer"].includes(payment.method)) return captureCard(tx, actor, {
    accountId: payment.accountId, gross: payment.value, date: payment.at, reference: payment.reference,
    sourceId: payment.requestKey, sourceType: "OBLIGATION", obligationId,
    saleId: obligation.saleId, salePaymentId: result.salePaymentId,
  });
  return appendMovement(tx, actor, {
    accountId: payment.accountId, amount: payment.value, date: payment.at,
    description: type === "RECEIVABLE" ? "Cobro de cartera" : "Pago a proveedor",
    reference: payment.reference, movementType: type === "RECEIVABLE" ? "SALE_COLLECTION" : "PURCHASE_PAYMENT",
    direction: type === "RECEIVABLE" ? "IN" : "OUT", sourceType: "OBLIGATION", sourceId: payment.requestKey,
    obligationId, salePaymentId: result.salePaymentId, purchasePaymentId: result.purchasePaymentId,
  });
}

export async function collectOrPay(actor: Actor, obligationId: string, type: TreasuryObligationType, input: Record<string, unknown>) {
  return financialTransaction((tx) => collectWithin(tx, actor, obligationId, type, input));
}

async function createAdvanceWithin(tx: Tx, actor: Actor, type: "CUSTOMER" | "SUPPLIER", input: Record<string, unknown>) {
  const payment = paymentInput(input), partyId = id(input.partyId);
  await party(tx, actor.tenantId, type, partyId);
  await paymentAccount(tx, actor, payment, type === "CUSTOMER" ? "RECEIVABLE" : "PAYABLE");
  const advanceId = requestId(actor.tenantId, payment.requestKey);
  const existing = await tx.treasuryAdvance.findFirst({ where: { id: advanceId, tenantId: actor.tenantId } });
  if (existing) {
    sameRequest([type, partyId, payment.accountId, payment.method, payment.value.toFixed(2), payment.reference, text(input.notes, "Notas", false, 2000)],
      [existing.type, existing.customerId ?? existing.supplierId, existing.treasuryAccountId, existing.paymentMethod, existing.amount.toFixed(2), existing.reference, existing.notes]);
    if (input.date && existing.date.getTime() !== payment.at.getTime()) throw new TreasuryError("La referencia ya se utilizó con otra fecha.", 409);
    return existing;
  }
  if (await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, sourceType: "ADVANCE", sourceId: payment.requestKey } }))
    throw new TreasuryError("El anticipo histórico ya existe y requiere conciliación de su referencia.", 409);
  const advance = await tx.treasuryAdvance.create({ data: {
    id: advanceId, tenantId: actor.tenantId, type,
    customerId: type === "CUSTOMER" ? partyId : null, supplierId: type === "SUPPLIER" ? partyId : null,
    amount: payment.value, balance: payment.value, appliedAmount: dec(0), date: payment.at,
    treasuryAccountId: payment.accountId, paymentMethod: payment.method, reference: payment.reference,
    notes: text(input.notes, "Notas", false, 2000), createdByUserId: actor.userId,
  } });
  if (!["cash", "transfer"].includes(payment.method)) await captureCard(tx, actor, {
    accountId: payment.accountId, gross: payment.value, date: payment.at, reference: payment.reference,
    sourceId: payment.requestKey, sourceType: "ADVANCE",
  });
  else await appendMovement(tx, actor, {
    accountId: payment.accountId, amount: payment.value, date: payment.at,
    description: type === "CUSTOMER" ? "Anticipo de cliente" : "Anticipo a proveedor",
    reference: payment.reference, direction: type === "CUSTOMER" ? "IN" : "OUT",
    movementType: type === "CUSTOMER" ? "CUSTOMER_ADVANCE" : "SUPPLIER_ADVANCE",
    sourceType: "ADVANCE", sourceId: payment.requestKey,
  });
  await audit(tx, actor, "advance_created", "TreasuryAdvance", advance.id, { requestKey: payment.requestKey, amount: payment.value.toFixed(2), reference: payment.reference });
  return advance;
}

export async function createAdvance(actor: Actor, type: "CUSTOMER" | "SUPPLIER", input: Record<string, unknown>) {
  return financialTransaction((tx) => createAdvanceWithin(tx, actor, type, input));
}

export async function applyAdvance(
  actor: Actor,
  advanceId: string,
  input: Record<string, unknown>,
) {
  return financialTransaction(async (tx) => {
    const requestKey = id(input.requestKey),
      obligationId = id(input.obligationId);
    const value = amount(input.amount);
    const existing = await tx.advanceApplication.findUnique({
      where: { tenantId_requestKey: { tenantId: actor.tenantId, requestKey } },
    });
    if (existing) {
      if (
        existing.advanceId !== advanceId ||
        existing.obligationId !== obligationId || !existing.amount.eq(value)
      )
        throw new TreasuryError("Referencia de aplicación ya utilizada.", 409);
      return existing;
    }
    await lock(tx, "TreasuryAdvance", actor.tenantId, [advanceId]);
    await lockObligation(tx, actor.tenantId, obligationId);
    const advance = await tx.treasuryAdvance.findFirst({
      where: { id: advanceId, tenantId: actor.tenantId },
    });
    const obligation = await tx.treasuryObligation.findFirst({
      where: { id: obligationId, tenantId: actor.tenantId },
    });
    if (
      !advance ||
      !obligation ||
      advance.status === "CANCELLED" ||
      (advance.type === "CUSTOMER"
        ? obligation.type !== "RECEIVABLE" ||
          advance.customerId !== obligation.customerId
        : obligation.type !== "PAYABLE" ||
          advance.supplierId !== obligation.supplierId)
    )
      throw new TreasuryError(
        "El anticipo y la obligación deben corresponder al mismo tercero y tipo.",
      );
    if (value.gt(advance.balance) || value.gt(obligation.balance))
      throw new TreasuryError(
        "La aplicación supera el saldo del anticipo o de la obligación.",
      );
    const applicationId = randomUUID();
    const payment = await recordObligationPayment(
      tx,
      actor,
      obligation,
      value,
      "advance",
      new Date(),
      `advance:${applicationId}`,
    );
    const balance = advance.balance.minus(value),
      appliedAmount = advance.appliedAmount.plus(value);
    await tx.treasuryAdvance.update({
      where: { id: advance.id },
      data: {
        balance,
        appliedAmount,
        status: balance.isZero() ? "APPLIED" : "PARTIALLY_APPLIED",
      },
    });
    const application = await tx.advanceApplication.create({
      data: {
        id: applicationId,
        tenantId: actor.tenantId,
        advanceId,
        obligationId,
        amount: value,
        requestKey,
        salePaymentId: payment.salePaymentId,
        purchasePaymentId: payment.purchasePaymentId,
        createdByUserId: actor.userId,
      },
    });
    await postAdvanceApplicationJournal(tx, actor, application);
    await audit(
      tx,
      actor,
      "advance_applied",
      "AdvanceApplication",
      application.id,
      { amount: value.toFixed(2), advanceId, obligationId },
    );
    return application;
  });
}

/** Allocate one evidenced receipt/payment across documents in one transaction. */
export async function collectOrPayBatch(actor: Actor, type: TreasuryObligationType, input: Record<string, unknown>) {
  const payment = paymentInput(input), partyId = id(input.partyId);
  if (!["cash", "transfer"].includes(payment.method)) throw new TreasuryError("Para distribuir una sola captura de tarjeta, registre el importe como anticipo y aplíquelo a los documentos. No se crean capturas ficticias por cada factura.");
  if (!Array.isArray(input.allocations) || input.allocations.length < 1 || input.allocations.length > 100)
    throw new TreasuryError("Seleccione entre uno y cien documentos.");
  const allocations = input.allocations.map((row: unknown) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new TreasuryError("Aplicación inválida.");
    const allocation = row as Record<string, unknown>;
    return { obligationId: id(allocation.obligationId), value: amount(allocation.amount) };
  }).sort((a, b) => a.obligationId.localeCompare(b.obligationId));
  if (new Set(allocations.map((row) => row.obligationId)).size !== allocations.length)
    throw new TreasuryError("Un documento no puede aparecer dos veces.");
  const allocated = allocations.reduce((sum, row) => sum.plus(row.value), dec(0));
  const excess = payment.value.minus(allocated);
  if (excess.lt(0) || (excess.gt(0) && input.excessAsAdvance !== true))
    throw new TreasuryError("El importe debe coincidir con las aplicaciones; registre explícitamente el excedente como anticipo.");
  const batchId = requestId(actor.tenantId, payment.requestKey);
  const requestFingerprint = fingerprint({ type, partyId, accountId: payment.accountId, method: payment.method,
    amount: payment.value.toFixed(2), reference: payment.reference, date: input.date ?? null,
    allocations: allocations.map((row) => [row.obligationId, row.value.toFixed(2)]), excessAsAdvance: input.excessAsAdvance === true });
  const keys = allocations.map((row) => `batch_${fingerprint([batchId, row.obligationId])}`);
  const advanceKey = `batch_${batchId}_advance`;
  return financialTransaction(async (tx) => {
    await party(tx, actor.tenantId, type === "RECEIVABLE" ? "CUSTOMER" : "SUPPLIER", partyId);
    const previous = await tx.auditLog.findFirst({ where: {
      tenantId: actor.tenantId, action: "treasury.payment_batch_recorded", entityType: "TreasuryPaymentBatch", entityId: batchId,
    } });
    if (previous && (previous.metadata as { requestFingerprint?: string } | null)?.requestFingerprint !== requestFingerprint)
      throw new TreasuryError("La referencia del pago combinado ya fue utilizada con otros datos.", 409);
    if (!previous) {
      for (const allocation of allocations) await lockObligation(tx, actor.tenantId, allocation.obligationId);
      for (const allocation of allocations) {
        const document = await tx.treasuryObligation.findFirst({ where: { id: allocation.obligationId, tenantId: actor.tenantId, type } });
        if (!document || (type === "RECEIVABLE" ? document.customerId : document.supplierId) !== partyId)
          throw new TreasuryError("Todos los documentos deben pertenecer al mismo tercero y empresa.", 409);
      }
      for (const [index, allocation] of allocations.entries()) await collectWithin(tx, actor, allocation.obligationId, type, {
        ...input, amount: allocation.value.toFixed(2), date: payment.at.toISOString(), requestKey: keys[index],
      });
      if (excess.gt(0)) await createAdvanceWithin(tx, actor, type === "RECEIVABLE" ? "CUSTOMER" : "SUPPLIER", {
        ...input, amount: excess.toFixed(2), date: payment.at.toISOString(), requestKey: advanceKey,
      });
      await tx.treasuryMovement.updateMany({ where: { tenantId: actor.tenantId, OR: [{ sourceType: "OBLIGATION", sourceId: { in: keys } }, { sourceType: "ADVANCE", sourceId: advanceKey }] }, data: { transferGroupId: batchId } });
      await audit(tx, actor, "payment_batch_recorded", "TreasuryPaymentBatch", batchId, {
        requestFingerprint, type, partyId, amount: payment.value.toFixed(2), allocated: allocated.toFixed(2), excess: excess.toFixed(2), reference: payment.reference,
      });
    }
    return { batchId, amount: payment.value, allocated, excess,
      movements: await tx.treasuryMovement.findMany({ where: { tenantId: actor.tenantId, sourceType: "OBLIGATION", sourceId: { in: keys } }, orderBy: { createdAt: "asc" } }),
      advance: excess.gt(0) ? await tx.treasuryAdvance.findFirst({ where: { tenantId: actor.tenantId, id: requestId(actor.tenantId, advanceKey) } }) : null,
    };
  });
}

export async function undoCommercialPayment(tx: Tx, actor: Actor, obligation: TreasuryObligation, value: ReturnType<typeof amount>,
  payment: { salePaymentId?: string | null; purchasePaymentId?: string | null }, at: Date, reason: string) {
  if (obligation.status === "CANCELLED" || obligation.paidAmount.lt(value))
    throw new TreasuryError("El documento fue cancelado o su saldo exige conciliación.", 409);
  const reversal = { reversedAt: at, reversedByUserId: actor.userId, reversalReason: reason };
  if (obligation.saleId) {
    const row = payment.salePaymentId ? await tx.lightweightPayment.findFirst({ where: { id: payment.salePaymentId, saleId: obligation.saleId, reversedAt: null } }) : null;
    const sale = await tx.lightweightSale.findFirst({ where: { id: obligation.saleId, tenantId: actor.tenantId }, include: { payments: true } });
    if (!row || !sale || sale.status === "canceled" || !row.amount.eq(value)) throw new TreasuryError("El abono de venta no está disponible para reversión.", 409);
    await tx.lightweightPayment.update({ where: { id: row.id }, data: reversal });
    const paid = await settledDocumentAmount(tx, actor.tenantId, "SALE", sale.id, sale.payments.filter((p) => p.id !== row.id));
    const paymentStatus = paid.eq(sale.total) ? "paid" : paid.gt(0) ? "partial" : "pending";
    await tx.lightweightSale.update({ where: { id: sale.id, tenantId: actor.tenantId }, data: { paymentStatus, status: paymentStatus === "paid" ? "paid" : "open" } });
    if (sale.customerId) await tx.lightweightCustomer.updateMany({ where: { id: sale.customerId, tenantId: actor.tenantId }, data: { balance: { increment: value } } });
  }
  if (obligation.purchaseDocumentId) {
    const row = payment.purchasePaymentId ? await tx.purchasePayment.findFirst({ where: { id: payment.purchasePaymentId, purchaseDocumentId: obligation.purchaseDocumentId, reversedAt: null } }) : null;
    const purchase = await tx.purchaseDocument.findFirst({ where: { id: obligation.purchaseDocumentId, tenantId: actor.tenantId, status: { in: ["REGISTERED", "AUTHORIZED"] } } });
    if (!row || !purchase || !row.amount.eq(value)) throw new TreasuryError("El pago de compra no está disponible para reversión.", 409);
    await tx.purchasePayment.update({ where: { id: row.id }, data: reversal });
  }
  const paidAmount = obligation.paidAmount.minus(value);
  await tx.treasuryObligation.update({ where: { id: obligation.id, tenantId: actor.tenantId }, data: {
    paidAmount, ...obligationState(obligation.originalAmount, paidAmount, obligation.dueDate),
  } });
}

/** This records a refund already performed; it never calls a payment provider. */
export async function reverseObligationPayment(actor: Actor, movementId: string, input: Record<string, unknown>) {
  const reason = text(input.reason, "Motivo de reversión", true, 2000)!;
  const reference = text(input.reference, "Referencia de devolución")!;
  const evidence = text(input.evidence, "Comprobante de devolución", true, 2000)!;
  const at = date(input.date), accountId = id(input.accountId), method = choice(input.method, ["cash", "transfer", "card"] as const);
  if (at > new Date()) throw new TreasuryError("La devolución no puede tener fecha futura.");
  return financialTransaction(async (tx) => {
    const original = await tx.treasuryMovement.findFirst({ where: { id: movementId, tenantId: actor.tenantId }, include: { reversal: true } });
    if (!original?.obligationId || original.sourceType !== "OBLIGATION") throw new TreasuryError("Seleccione un cobro o pago de cartera.", 404);
    await lockObligation(tx, actor.tenantId, original.obligationId);
    await lock(tx, "TreasuryMovement", actor.tenantId, [movementId]);
    if (original.reversal) {
      sameRequest([accountId, reference, at.toISOString()], [original.reversal.accountId, original.reversal.reference, original.reversal.date.toISOString()]);
      return original.reversal;
    }
    if (!["CONFIRMED", "RECONCILED"].includes(original.status) || at < original.date) throw new TreasuryError("Fecha o cobro original incompatible con la devolución.", 409);
    const obligation = await tx.treasuryObligation.findFirst({ where: { id: original.obligationId, tenantId: actor.tenantId } });
    if (!obligation) throw new TreasuryError("Documento no encontrado.", 404);
    if (obligation.saleId && await tx.saleRefundObligation.findFirst({ where: { tenantId: actor.tenantId, saleId: obligation.saleId } }))
      throw new TreasuryError("La venta ya tiene una devolución de anulación; use su flujo de devolución vinculada.", 409);
    const cards = await tx.cardTransaction.findMany({ where: { tenantId: actor.tenantId, sourceId: original.sourceId } });
    if (original.movementType === "CARD_COLLECTION" && (cards.length !== 1 || cards[0].status !== "SETTLED"))
      throw new TreasuryError("El cobro con tarjeta debe estar acreditado antes de registrar la devolución efectiva.", 409);
    const account = await tx.treasuryAccount.findFirst({ where: { id: accountId, tenantId: actor.tenantId, active: true, type: method === "cash" ? "CASH" : "BANK" } });
    if (!account) throw new TreasuryError("Cuenta de devolución incompatible.");
    if (await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, sourceType: "REVERSAL", reference } }))
      throw new TreasuryError("La referencia de devolución ya está registrada.", 409);
    await undoCommercialPayment(tx, actor, obligation, original.amount, original, at, reason);
    const movement = await appendMovement(tx, actor, {
      accountId, amount: original.amount, date: at, description: `Devolución efectiva de ${original.id}: ${reason}`,
      reference, direction: original.direction === "IN" ? "OUT" : "IN", movementType: "ADJUSTMENT",
      sourceType: "REVERSAL", sourceId: original.id, reversalOfId: original.id, obligationId: obligation.id,
    });
    await audit(tx, actor, "obligation_payment_reversed", "TreasuryMovement", original.id, { reversalId: movement.id, reason, evidence, reference, originalSessionId: original.cashSessionId, sessionId: movement.cashSessionId });
    return movement;
  });
}

export async function reverseAdvanceApplication(actor: Actor, applicationId: string, input: Record<string, unknown>) {
  const reason = text(input.reason, "Motivo de reversión", true, 2000)!;
  return financialTransaction(async (tx) => {
    const application = await tx.advanceApplication.findFirst({ where: { id: applicationId, tenantId: actor.tenantId } });
    if (!application) throw new TreasuryError("Aplicación no encontrada.", 404);
    await lock(tx, "TreasuryAdvance", actor.tenantId, [application.advanceId]);
    await lockObligation(tx, actor.tenantId, application.obligationId);
    const current = await tx.advanceApplication.findFirst({ where: { id: applicationId, tenantId: actor.tenantId } });
    if (!current) throw new TreasuryError("Aplicación no encontrada.", 404);
    if (current.reversedAt) return current;
    const advance = await tx.treasuryAdvance.findFirst({ where: { id: current.advanceId, tenantId: actor.tenantId } });
    const obligation = await tx.treasuryObligation.findFirst({ where: { id: current.obligationId, tenantId: actor.tenantId } });
    if (!advance || !obligation || advance.status === "CANCELLED" || advance.appliedAmount.lt(current.amount)) throw new TreasuryError("El anticipo exige conciliación antes de revertir.", 409);
    const at = new Date();
    await undoCommercialPayment(tx, actor, obligation, current.amount, current, at, reason);
    const appliedAmount = advance.appliedAmount.minus(current.amount), balance = advance.balance.plus(current.amount);
    if (balance.gt(advance.amount)) throw new TreasuryError("La reversión supera el anticipo original.", 409);
    await tx.treasuryAdvance.update({ where: { id: advance.id, tenantId: actor.tenantId }, data: { appliedAmount, balance, status: appliedAmount.isZero() ? "AVAILABLE" : "PARTIALLY_APPLIED" } });
    const result = await tx.advanceApplication.update({ where: { id: current.id, tenantId: actor.tenantId }, data: { reversedAt: at, reversedByUserId: actor.userId, reversalReason: reason } });
    await reverseAdvanceApplicationJournal(tx, actor, current, at);
    await audit(tx, actor, "advance_application_reversed", "AdvanceApplication", current.id, { reason, amount: current.amount.toFixed(2), advanceId: advance.id, obligationId: obligation.id });
    return result;
  });
}

export async function partyStatement(actor: Actor, type: "CUSTOMER" | "SUPPLIER", partyId: string, params: URLSearchParams) {
  const db = getPrismaClient(), pagination = pageParams(params), now = localDay();
  const counterparty = type === "CUSTOMER"
    ? await db.lightweightCustomer.findFirst({ where: { id: partyId, tenantId: actor.tenantId }, select: { id: true, name: true, identification: true } })
    : await db.lightweightSupplier.findFirst({ where: { id: partyId, tenantId: actor.tenantId }, select: { id: true, name: true, identification: true } });
  if (!counterparty) throw new TreasuryError("Tercero no encontrado en esta empresa.", 404);
  const partyWhere = type === "CUSTOMER" ? { customerId: partyId } : { supplierId: partyId };
  const where = { tenantId: actor.tenantId, type: type === "CUSTOMER" ? "RECEIVABLE" as const : "PAYABLE" as const, ...partyWhere };
  const range = params.get("from") || params.get("to") ? {
    ...(params.get("from") ? { gte: date(params.get("from")) } : {}),
    ...(params.get("to") ? { lt: nextDay(date(params.get("to"))) } : {}),
  } : undefined;
  if (range?.gte && range?.lt && range.gte >= range.lt) throw new TreasuryError("Rango de fechas inválido.");
  const [documents, count, outstanding, overdue, advances, paymentHistory, applications] = await Promise.all([
    db.treasuryObligation.findMany({ where, orderBy: [{ dueDate: "asc" }, { id: "asc" }], skip: (pagination.page - 1) * pagination.pageSize, take: pagination.pageSize }),
    db.treasuryObligation.count({ where }),
    db.treasuryObligation.aggregate({ where: { ...where, status: { not: "CANCELLED" } }, _sum: { balance: true } }),
    db.treasuryObligation.aggregate({ where: { ...where, status: { not: "CANCELLED" }, dueDate: { lt: now } }, _sum: { balance: true } }),
    db.treasuryAdvance.findMany({ where: { tenantId: actor.tenantId, type, ...partyWhere, status: { not: "CANCELLED" } }, orderBy: { date: "asc" }, take: 101 }),
    db.treasuryMovement.findMany({ where: { tenantId: actor.tenantId, obligation: { type: where.type, ...partyWhere }, ...(range ? { date: range } : {}) },
      include: { reversal: true }, orderBy: [{ date: "desc" }, { id: "desc" }], skip: (pagination.page - 1) * pagination.pageSize, take: pagination.pageSize }),
    db.advanceApplication.findMany({ where: { tenantId: actor.tenantId, obligation: { type: where.type, ...partyWhere }, ...(range ? { createdAt: range } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (pagination.page - 1) * pagination.pageSize, take: pagination.pageSize }),
  ]);
  const availableCredit = await db.treasuryAdvance.aggregate({ where: { tenantId: actor.tenantId, type, ...partyWhere, status: { not: "CANCELLED" } }, _sum: { balance: true } });
  return {
    party: counterparty, type, ...pagination, total: count, totalPages: Math.ceil(count / pagination.pageSize),
    outstanding: outstanding._sum.balance ?? dec(0), overdue: overdue._sum.balance ?? dec(0), availableCredit: availableCredit._sum.balance ?? dec(0),
    documents: documents.map((document) => ({ ...document, overdue: document.status !== "CANCELLED" && document.balance.gt(0) && localDay(document.dueDate) < now })),
    advances: advances.slice(0, 100), advancesHasMore: advances.length > 100,
    payments: paymentHistory, advanceApplications: applications,
    range: { from: range?.gte ?? null, to: range?.lt ?? null },
  };
}
