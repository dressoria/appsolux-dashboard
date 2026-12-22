import "@/lib/security/server-only";
import type { AccountingAccountMappingKey, AccountingSourceType, AdvanceApplication, TreasuryMovement } from "@prisma/client";
import { reverseJournalEntry } from "@/lib/core/accounting-journal";
import { audit, type Actor, type Tx } from "./db";
import { dec, TreasuryError } from "./domain";

type Line = { accountId: string; debit: ReturnType<typeof dec>; credit: ReturnType<typeof dec> };
async function enabled(tx: Tx, tenantId: string) { return (await tx.accountingSettings.findUnique({ where: { tenantId } }))?.autoPostingEnabled === true; }
async function validAccount(tx: Tx, tenantId: string, id: string | null | undefined, root?: string) {
  const row = id ? await tx.accountingAccount.findFirst({ where: { id, tenantId, active: true, allowsPosting: true, isGroup: false } }) : null;
  if (!row || root && row.rootType !== root) throw new TreasuryError("Configure una cuenta contable compatible de esta empresa antes de operar.", 409);
  return row.id;
}
async function mapped(tx: Tx, tenantId: string, key: AccountingAccountMappingKey, root?: string) {
  const mapping = await tx.accountingAccountMapping.findFirst({ where: { tenantId, key } });
  const roots: Partial<Record<AccountingAccountMappingKey, string>> = {
    CUSTOMER_RECEIVABLE_LOCAL: "ASSET", SUPPLIER_ADVANCE_LOCAL: "ASSET", SUPPLIER_PAYABLE_LOCAL: "LIABILITY", CUSTOMER_ADVANCE_LOCAL: "LIABILITY", VAT_OUTPUT: "LIABILITY",
    TREASURY_BANK_FEES: "COST_EXPENSE", TREASURY_OTHER_EXPENSE: "COST_EXPENSE", TREASURY_CASH_DIFFERENCE_LOSS: "COST_EXPENSE",
    TREASURY_OTHER_INCOME: "INCOME", TREASURY_CASH_DIFFERENCE_GAIN: "INCOME",
  };
  return validAccount(tx, tenantId, mapping?.accountId, root ?? roots[key]);
}
async function funds(tx: Tx, tenantId: string, id: string) {
  const account = await tx.treasuryAccount.findFirst({ where: { id, tenantId } });
  return validAccount(tx, tenantId, account?.accountingAccountId, "ASSET");
}
async function journal(tx: Tx, actor: Actor, sourceType: AccountingSourceType, sourceId: string, at: Date, description: string, lines: Line[]) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.tenantId}), hashtext('accounting-journal-number'))::text`;

  const existing = await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType, sourceId } });
  if (existing) return existing;
  if (!Number.isFinite(at.getTime())) {
    throw new TreasuryError("Fecha contable inválida.", 400);
  }

  if (await tx.accountingPeriod.findFirst({
    where: {
      tenantId: actor.tenantId,
      year: at.getUTCFullYear(),
      month: { in: [0, at.getUTCMonth() + 1] },
      status: { in: ["CLOSED", "LOCKED"] },
    },
  })) {
    throw new TreasuryError("El período contable está cerrado.", 409);
  }
  const debit = lines.reduce((sum, l) => sum.plus(l.debit), dec(0)), credit = lines.reduce((sum, l) => sum.plus(l.credit), dec(0));
  if (!debit.gt(0) || !debit.eq(credit) || lines.some((l) => l.debit.lt(0) || l.credit.lt(0))) throw new TreasuryError("El asiento financiero no cuadra.", 409);
  const entry = await tx.accountingJournalEntry.create({ data: { tenantId: actor.tenantId, number: `ADJTES-${sourceType}-${sourceId}`, sourceType, sourceId, date: at, description,
    status: "POSTED", totalDebit: debit, totalCredit: credit, createdByUserId: actor.userId, postedByUserId: actor.userId, postedAt: new Date() } });
  await tx.accountingJournalLine.createMany({ data: lines.map((l) => ({ ...l, tenantId: actor.tenantId, entryId: entry.id, reference: sourceId })) });
  await audit(tx, actor, "journal_posted", "AccountingJournalEntry", entry.id, { sourceType, sourceId });
  return entry;
}
const pair = (debitAccount: string, creditAccount: string, value: ReturnType<typeof dec>): Line[] => [
  { accountId: debitAccount, debit: value, credit: dec(0) }, { accountId: creditAccount, debit: dec(0), credit: value },
];

/** New internal sales use their server-calculated lines, without SRI authorization claims. */
export async function postSaleJournal(tx: Tx, actor: Actor, saleId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "SALE", sourceId: saleId } })) return null;
  const sale = await tx.lightweightSale.findFirst({ where: { id: saleId, tenantId: actor.tenantId }, include: { items: { include: { product: true } } } });
  if (!sale || sale.status === "canceled") throw new TreasuryError("Venta no disponible para contabilizar.", 409);
  const lines: Line[] = [{ accountId: await mapped(tx, actor.tenantId, "CUSTOMER_RECEIVABLE_LOCAL", "ASSET"), debit: sale.total, credit: dec(0) }];
  for (const item of sale.items) {
    const base = item.total.minus(item.taxAmount);
    const key = item.taxCategory === "NON_OBJECT" ? "SALES_NON_OBJECT" : item.taxCategory === "EXEMPT" ? "SALES_EXEMPT" : item.taxAmount.gt(0) ? "SALES_TAXABLE" : "SALES_ZERO";
    const accountId = item.product.salesAccountId ? await validAccount(tx, actor.tenantId, item.product.salesAccountId, "INCOME") : await mapped(tx, actor.tenantId, key, "INCOME");
    if (base.gt(0)) lines.push({ accountId, debit: dec(0), credit: base });
  }
  if (sale.taxTotal.gt(0)) lines.push({ accountId: await mapped(tx, actor.tenantId, "VAT_OUTPUT", "LIABILITY"), debit: dec(0), credit: sale.taxTotal });
  return journal(tx, actor, "SALE", saleId, sale.createdAt, `Venta interna ${saleId}`, lines);
}

/** Called in the same transaction as the movement. Refunds already have their own journal. */
export async function postTreasuryMovementJournal(tx: Tx, actor: Actor, movement: TreasuryMovement) {
  if (!["CONFIRMED", "RECONCILED"].includes(movement.status) || movement.sourceType === "SALE_REFUND" || !await enabled(tx, actor.tenantId)) return null;
  if (movement.reversalOfId) {
    const original = await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "TREASURY", sourceId: movement.reversalOfId }, include: { lines: true } });
    if (!original) throw new TreasuryError("El cobro original requiere conciliación contable antes de su reversión.", 409);
    if (original.status === "REVERSED") return original;
    const originalMovement = await tx.treasuryMovement.findFirst({ where: { id: movement.reversalOfId, tenantId: actor.tenantId } });
    if (!originalMovement || !originalMovement.amount.eq(movement.amount)) throw new TreasuryError("La reversión no coincide con el importe original.", 409);
    if (originalMovement.accountId !== movement.accountId) {
      const originalFunds = await funds(tx, actor.tenantId, originalMovement.accountId), actualFunds = await funds(tx, actor.tenantId, movement.accountId);
      const lines = original.lines.map((line) => ({ accountId: line.accountId === originalFunds ? actualFunds : line.accountId, debit: line.credit, credit: line.debit }));
      if (!original.lines.some((line) => line.accountId === originalFunds)) throw new TreasuryError("La cuenta original exige conciliación contable.", 409);
      const reversal = await journal(tx, actor, "REVERSAL", original.id, movement.date, movement.description, lines);
      await tx.accountingJournalEntry.update({ where: { id: reversal.id, tenantId: actor.tenantId }, data: { reversalOfId: original.id } });
      await tx.accountingJournalEntry.update({ where: { id: original.id, tenantId: actor.tenantId }, data: { status: "REVERSED", reversedByUserId: actor.userId, reversedAt: new Date() } });
      return reversal;
    }
    return reverseJournalEntry(actor.tenantId, original.id, actor.userId, movement.date, tx);
  }
  if (movement.sourceType === "TRANSFER") {
    if (movement.direction !== "IN") return null;
    const outgoing = await tx.treasuryMovement.findFirst({ where: { tenantId: actor.tenantId, sourceType: "TRANSFER", sourceId: movement.sourceId, direction: "OUT", transferGroupId: movement.transferGroupId } });
    if (!outgoing || !outgoing.amount.eq(movement.amount)) throw new TreasuryError("Transferencia contable incompleta.", 409);
    return journal(tx, actor, "TREASURY", movement.id, movement.date, movement.description, pair(await funds(tx, actor.tenantId, movement.accountId), await funds(tx, actor.tenantId, outgoing.accountId), movement.amount));
  }
  const asset = await funds(tx, actor.tenantId, movement.accountId);
  if (movement.movementType === "CARD_SETTLEMENT") {
    if (movement.direction !== "IN") return null;
    const card = await tx.cardTransaction.findFirst({ where: { id: movement.sourceId, tenantId: actor.tenantId } });
    if (!card) throw new TreasuryError("Captura original no disponible.", 409);
    return journal(tx, actor, "TREASURY", movement.id, movement.date, movement.description, pair(asset, await funds(tx, actor.tenantId, card.cardAccountId), movement.amount));
  }
  let key: AccountingAccountMappingKey;
  if (movement.movementType === "CARD_FEE" || movement.movementType === "BANK_FEE") key = "TREASURY_BANK_FEES";
  else if (movement.sourceType === "ADVANCE") key = movement.direction === "IN" ? "CUSTOMER_ADVANCE_LOCAL" : "SUPPLIER_ADVANCE_LOCAL";
  else if (movement.obligationId) {
    const obligation = await tx.treasuryObligation.findFirst({ where: { id: movement.obligationId, tenantId: actor.tenantId } });
    if (!obligation) throw new TreasuryError("Documento contable no disponible.", 409);
    key = obligation.type === "RECEIVABLE" ? "CUSTOMER_RECEIVABLE_LOCAL" : "SUPPLIER_PAYABLE_LOCAL";
  } else if (movement.salePaymentId) key = "CUSTOMER_RECEIVABLE_LOCAL";
  else if (movement.purchasePaymentId) key = "SUPPLIER_PAYABLE_LOCAL";
  else if (movement.sourceId.startsWith("cash-count:")) key = movement.direction === "IN" ? "TREASURY_CASH_DIFFERENCE_GAIN" : "TREASURY_CASH_DIFFERENCE_LOSS";
  else key = movement.direction === "IN" ? "TREASURY_OTHER_INCOME" : "TREASURY_OTHER_EXPENSE";
  const counterpart = await mapped(tx, actor.tenantId, key);
  if (asset === counterpart) throw new TreasuryError("La contrapartida contable debe ser distinta de los fondos.", 409);
  return journal(tx, actor, "TREASURY", movement.id, movement.date, movement.description,
    movement.direction === "IN" ? pair(asset, counterpart, movement.amount) : pair(counterpart, asset, movement.amount));
}

export async function postPurchaseJournal(tx: Tx, actor: Actor, purchaseId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "PURCHASE", sourceId: purchaseId } })) return null;
  const purchase = await tx.purchaseDocument.findFirst({
    where: { id: purchaseId, tenantId: actor.tenantId, status: { in: ["REGISTERED", "AUTHORIZED"] } },
    include: { items: { include: { product: { select: { purchaseAccountId: true, inventoryAccountId: true, type: true, trackInventory: true, taxCategory: true } } } } },
  });
  if (!purchase) throw new TreasuryError("Compra no disponible para contabilizar.", 409);

  const lines: Line[] = [];

  for (const item of purchase.items) {
    const base = dec(item.subtotal);
    if (!base.gt(0)) continue;

    const isMerchandise = purchase.purchaseType === "MERCHANDISE" ||
      (item.product && item.product.type !== "SERVICE" && item.product.trackInventory);

    if (isMerchandise) {
      const taxKey = item.product?.taxCategory === "NON_OBJECT" ? "INVENTORY_NON_OBJECT"
        : item.product?.taxCategory === "EXEMPT" ? "INVENTORY_EXEMPT"
        : dec(item.taxRate).gt(0) ? "INVENTORY_TAXABLE" : "INVENTORY_ZERO";
      const accountId = item.product?.inventoryAccountId
        ? await validAccount(tx, actor.tenantId, item.product.inventoryAccountId, "ASSET")
        : await mapped(tx, actor.tenantId, taxKey as AccountingAccountMappingKey, "ASSET");
      lines.push({ accountId, debit: base, credit: dec(0) });
    } else {
      const accountId = item.product?.purchaseAccountId
        ? await validAccount(tx, actor.tenantId, item.product.purchaseAccountId, "COST_EXPENSE")
        : await mapped(tx, actor.tenantId, "VAT_COST_EXPENSE", "COST_EXPENSE");
      lines.push({ accountId, debit: base, credit: dec(0) });
    }
  }

  if (purchase.ivaTotal.gt(0)) {
    lines.push({ accountId: await mapped(tx, actor.tenantId, "VAT_INPUT", "ASSET"), debit: purchase.ivaTotal, credit: dec(0) });
  }

  if (lines.length === 0) return null;

  const payableAccount = await mapped(tx, actor.tenantId, "SUPPLIER_PAYABLE_LOCAL", "LIABILITY");
  lines.push({ accountId: payableAccount, debit: dec(0), credit: purchase.total });

  const ref = purchase.supplierDocumentNumber ?? purchaseId;
  return journal(tx, actor, "PURCHASE", purchaseId, purchase.issueDate ?? purchase.createdAt, `Compra ${ref}`, lines);
}

export async function postAdvanceApplicationJournal(tx: Tx, actor: Actor, application: AdvanceApplication) {
  if (!await enabled(tx, actor.tenantId)) return null;
  const advance = await tx.treasuryAdvance.findFirst({ where: { id: application.advanceId, tenantId: actor.tenantId } });
  if (!advance) throw new TreasuryError("Anticipo contable no disponible.", 409);
  const customer = advance.type === "CUSTOMER";
  const credit = await mapped(tx, actor.tenantId, customer ? "CUSTOMER_RECEIVABLE_LOCAL" : "SUPPLIER_ADVANCE_LOCAL");
  const debit = await mapped(tx, actor.tenantId, customer ? "CUSTOMER_ADVANCE_LOCAL" : "SUPPLIER_PAYABLE_LOCAL");
  return journal(tx, actor, "TREASURY", `advance:${application.id}`, application.createdAt, "Aplicación de anticipo sin movimiento de dinero", pair(debit, credit, application.amount));
}
export async function reverseAdvanceApplicationJournal(tx: Tx, actor: Actor, application: AdvanceApplication, at: Date) {
  if (!await enabled(tx, actor.tenantId)) return null;
  const entry = await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "TREASURY", sourceId: `advance:${application.id}` } });
  if (!entry) throw new TreasuryError("La aplicación original requiere conciliación contable.", 409);
  return reverseJournalEntry(actor.tenantId, entry.id, actor.userId, at, tx);
}

export async function postCogsJournal(tx: Tx, actor: Actor, saleId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "COGS", sourceId: saleId } })) return null;
  const sale = await tx.lightweightSale.findFirst({
    where: { id: saleId, tenantId: actor.tenantId },
    include: { items: { include: { product: { select: { id: true, type: true, trackInventory: true, cost: true, cogsAccountId: true, inventoryAccountId: true, taxCategory: true } } } } },
  });
  if (!sale || sale.status === "canceled") return null;

  const lines: Line[] = [];
  for (const item of sale.items) {
    if (!item.product || item.product.type === "SERVICE" || !item.product.trackInventory) continue;
    const unitCost = dec(item.product.cost ?? 0);
    const totalCost = unitCost.mul(item.quantity);
    if (!totalCost.gt(0)) continue;

    const cogsKey = item.product.taxCategory === "NON_OBJECT" ? "COGS_NON_OBJECT"
      : item.product.taxCategory === "EXEMPT" ? "COGS_EXEMPT"
      : item.taxAmount.gt(0) ? "COGS_TAXABLE" : "COGS_ZERO";
    const cogsAccount = item.product.cogsAccountId
      ? await validAccount(tx, actor.tenantId, item.product.cogsAccountId, "COST_EXPENSE")
      : await mapped(tx, actor.tenantId, cogsKey as AccountingAccountMappingKey, "COST_EXPENSE");

    const invKey = item.product.taxCategory === "NON_OBJECT" ? "INVENTORY_NON_OBJECT"
      : item.product.taxCategory === "EXEMPT" ? "INVENTORY_EXEMPT"
      : item.taxAmount.gt(0) ? "INVENTORY_TAXABLE" : "INVENTORY_ZERO";
    const invAccount = item.product.inventoryAccountId
      ? await validAccount(tx, actor.tenantId, item.product.inventoryAccountId, "ASSET")
      : await mapped(tx, actor.tenantId, invKey as AccountingAccountMappingKey, "ASSET");

    lines.push({ accountId: cogsAccount, debit: totalCost, credit: dec(0) });
    lines.push({ accountId: invAccount, debit: dec(0), credit: totalCost });
  }

  if (lines.length === 0) return null;
  return journal(tx, actor, "COGS", saleId, sale.createdAt, `Costo de ventas – venta ${saleId}`, lines);
}

export async function postPurchaseCreditNoteJournal(tx: Tx, actor: Actor, purchaseId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "PURCHASE_CREDIT_NOTE", sourceId: purchaseId } })) return null;
  const purchase = await tx.purchaseDocument.findFirst({
    where: { id: purchaseId, tenantId: actor.tenantId, documentType: "CREDIT_NOTE" },
    include: { items: { include: { product: { select: { purchaseAccountId: true, inventoryAccountId: true, type: true, trackInventory: true, taxCategory: true } } } } },
  });
  if (!purchase) throw new TreasuryError("NC de compra no disponible para contabilizar.", 409);

  const lines: Line[] = [];

  const payableAccount = await mapped(tx, actor.tenantId, "SUPPLIER_PAYABLE_LOCAL", "LIABILITY");
  lines.push({ accountId: payableAccount, debit: purchase.total, credit: dec(0) });

  for (const item of purchase.items) {
    const base = dec(item.subtotal);
    if (!base.gt(0)) continue;

    const isMerchandise = item.product && item.product.type !== "SERVICE" && item.product.trackInventory;
    if (isMerchandise) {
      const taxKey = item.product?.taxCategory === "NON_OBJECT" ? "INVENTORY_NON_OBJECT"
        : item.product?.taxCategory === "EXEMPT" ? "INVENTORY_EXEMPT"
        : dec(item.taxRate).gt(0) ? "INVENTORY_TAXABLE" : "INVENTORY_ZERO";
      const accountId = item.product?.inventoryAccountId
        ? await validAccount(tx, actor.tenantId, item.product.inventoryAccountId, "ASSET")
        : await mapped(tx, actor.tenantId, taxKey as AccountingAccountMappingKey, "ASSET");
      lines.push({ accountId, debit: dec(0), credit: base });
    } else {
      const accountId = item.product?.purchaseAccountId
        ? await validAccount(tx, actor.tenantId, item.product.purchaseAccountId, "COST_EXPENSE")
        : await mapped(tx, actor.tenantId, "VAT_COST_EXPENSE", "COST_EXPENSE");
      lines.push({ accountId, debit: dec(0), credit: base });
    }
  }

  if (purchase.ivaTotal.gt(0)) {
    lines.push({ accountId: await mapped(tx, actor.tenantId, "VAT_INPUT", "ASSET"), debit: dec(0), credit: purchase.ivaTotal });
  }

  const ref = purchase.supplierDocumentNumber ?? purchaseId;
  return journal(tx, actor, "PURCHASE_CREDIT_NOTE", purchaseId, purchase.issueDate ?? purchase.createdAt, `NC compra ${ref}`, lines);
}

export async function postWithholdingEmittedJournal(tx: Tx, actor: Actor, documentId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "WITHHOLDING_EMITTED", sourceId: documentId } })) return null;

  const doc = await tx.sriDocument.findFirst({
    where: { id: documentId, tenantId: actor.tenantId, documentType: "WITHHOLDING" },
    select: { id: true, issuedAt: true, createdAt: true, customerName: true, withholdingLines: { select: { withholdingCodeId: true, retainedAmount: true } } },
  });
  if (!doc || doc.withholdingLines.length === 0) return null;

  const lines: Line[] = [];
  let total = dec(0);

  for (const wl of doc.withholdingLines) {
    const amount = dec(wl.retainedAmount);
    if (!amount.gt(0)) continue;
    total = total.plus(amount);

    let liabilityAccountId: string | null = null;
    if (wl.withholdingCodeId) {
      const mapping = await tx.taxWithholdingAccountMapping.findFirst({ where: { tenantId: actor.tenantId, withholdingCodeId: wl.withholdingCodeId } });
      liabilityAccountId = mapping?.liabilityAccountId ?? null;
    }
    const accountId = liabilityAccountId
      ? await validAccount(tx, actor.tenantId, liabilityAccountId, "LIABILITY")
      : await mapped(tx, actor.tenantId, "ASSUMED_WITHHOLDING_LIABILITY", "LIABILITY");
    lines.push({ accountId, debit: dec(0), credit: amount });
  }

  if (!total.gt(0)) return null;
  lines.unshift({ accountId: await mapped(tx, actor.tenantId, "SUPPLIER_PAYABLE_LOCAL", "LIABILITY"), debit: total, credit: dec(0) });
  return journal(tx, actor, "WITHHOLDING_EMITTED", documentId, doc.issuedAt ?? doc.createdAt, `Retención emitida a ${doc.customerName}`, lines);
}

export async function postWithholdingReceivedJournal(tx: Tx, actor: Actor, documentId: string) {
  if (!await enabled(tx, actor.tenantId)) return null;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "WITHHOLDING_RECEIVED", sourceId: documentId } })) return null;

  const doc = await tx.sriDocument.findFirst({
    where: { id: documentId, tenantId: actor.tenantId, documentType: "WITHHOLDING" },
    select: { id: true, issuedAt: true, createdAt: true, customerName: true, withholdingLines: { select: { withholdingCodeId: true, retainedAmount: true } } },
  });
  if (!doc || doc.withholdingLines.length === 0) return null;

  const lines: Line[] = [];
  let total = dec(0);

  for (const wl of doc.withholdingLines) {
    const amount = dec(wl.retainedAmount);
    if (!amount.gt(0)) continue;
    total = total.plus(amount);

    let assetAccountId: string | null = null;
    if (wl.withholdingCodeId) {
      const mapping = await tx.taxWithholdingAccountMapping.findFirst({ where: { tenantId: actor.tenantId, withholdingCodeId: wl.withholdingCodeId } });
      assetAccountId = mapping?.assetAccountId ?? null;
    }
    const accountId = assetAccountId
      ? await validAccount(tx, actor.tenantId, assetAccountId, "ASSET")
      : await mapped(tx, actor.tenantId, "ASSUMED_WITHHOLDING_EXPENSE" as AccountingAccountMappingKey, "COST_EXPENSE");
    lines.push({ accountId, debit: amount, credit: dec(0) });
  }

  if (!total.gt(0)) return null;
  lines.push({ accountId: await mapped(tx, actor.tenantId, "CUSTOMER_RECEIVABLE_LOCAL", "ASSET"), debit: dec(0), credit: total });
  return journal(tx, actor, "WITHHOLDING_RECEIVED", documentId, doc.issuedAt ?? doc.createdAt, `Retención recibida de ${doc.customerName}`, lines);
}

export async function postInventoryAdjustmentJournal(tx: Tx, actor: Actor, adjustmentId: string, productId: string, quantity: number) {
  if (!await enabled(tx, actor.tenantId)) return null;
  const sourceId = `inv-adj:${adjustmentId}:${productId}`;
  if (await tx.accountingJournalEntry.findFirst({ where: { tenantId: actor.tenantId, sourceType: "INVENTORY_ADJUSTMENT", sourceId } })) return null;

  const product = await tx.lightweightProduct.findFirst({
    where: { id: productId, tenantId: actor.tenantId },
    select: { cost: true, inventoryAccountId: true, taxCategory: true, name: true },
  });
  if (!product) return null;

  const totalValue = dec(product.cost ?? 0).mul(Math.abs(quantity));
  if (!totalValue.gt(0)) return null;

  const invKey = product.taxCategory === "NON_OBJECT" ? "INVENTORY_NON_OBJECT"
    : product.taxCategory === "EXEMPT" ? "INVENTORY_EXEMPT"
    : "INVENTORY_TAXABLE";
  const invAccount = product.inventoryAccountId
    ? await validAccount(tx, actor.tenantId, product.inventoryAccountId, "ASSET")
    : await mapped(tx, actor.tenantId, invKey as AccountingAccountMappingKey, "ASSET");
  const adjAccount = await mapped(tx, actor.tenantId, "PHYSICAL_COUNT_ADJUSTMENT", "COST_EXPENSE");

  const lines: Line[] = quantity > 0
    ? [{ accountId: invAccount, debit: totalValue, credit: dec(0) }, { accountId: adjAccount, debit: dec(0), credit: totalValue }]
    : [{ accountId: adjAccount, debit: totalValue, credit: dec(0) }, { accountId: invAccount, debit: dec(0), credit: totalValue }];

  return journal(tx, actor, "INVENTORY_ADJUSTMENT", sourceId, new Date(), `Ajuste inventario: ${product.name}`, lines);
}
