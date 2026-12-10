import "@/lib/security/server-only";
import { createHash } from "node:crypto";
import { Prisma, type LightweightPaymentMethod } from "@prisma/client";

const METHODS = new Set<string>(["cash", "transfer", "deposit", "card", "credit_card", "debit_card", "check", "credit"]);

export function assertSalePaymentMethod(value: unknown): asserts value is LightweightPaymentMethod {
  if (typeof value !== "string" || !METHODS.has(value)) throw new Error("Método de pago no válido.");
}

/** Payments have cents, unlike product unit prices which retain six decimals. */
export function salePaymentMoney(value: unknown, label = "El importe", allowZero = false) {
  if ((typeof value !== "number" && typeof value !== "string") || value === "" ||
      (typeof value === "number" && !Number.isFinite(value))) throw new Error(`${label} no es válido.`);
  let result: Prisma.Decimal;
  try { result = new Prisma.Decimal(value); } catch { throw new Error(`${label} no es válido.`); }
  if (!result.isFinite() || result.lt(0) || (!allowZero && result.isZero()) || result.decimalPlaces() > 2 || result.gte("10000000000")) {
    throw new Error(`${label} debe ser positivo y tener máximo dos decimales.`);
  }
  return result;
}

export function paymentText(value: unknown, label: string) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || value.trim().length > 200) throw new Error(`${label} no es válida.`);
  return value.trim() || undefined;
}

export function paymentDate(value: string | undefined) {
  if (!value) return undefined;
  const result = new Date(value);
  if (!Number.isFinite(result.getTime())) throw new Error("Fecha de vencimiento no válida.");
  return result;
}

export type ValidatedSalePayment = {
  method: LightweightPaymentMethod;
  amount: Prisma.Decimal;
  treasuryAccountId?: string;
  referenceNumber?: string;
  batchNumber?: string;
  voucherNumber?: string;
  dueDate?: Date;
};
export type SalePaymentRequest = {
  method: LightweightPaymentMethod;
  amount: number;
  treasuryAccountId?: string;
  referenceNumber?: string;
  batchNumber?: string;
  voucherNumber?: string;
  dueDate?: string;
};

export function validateSalePayments(total: Prisma.Decimal, input: {
  paymentMethod: LightweightPaymentMethod; paidAmount?: number; treasuryAccountId?: string;
  payments?: SalePaymentRequest[]; cashReceived?: number;
  referenceNumber?: string; voucherNumber?: string; batchNumber?: string;
}) {
  assertSalePaymentMethod(input.paymentMethod);
  const payments: ValidatedSalePayment[] = [];
  let declaredCredit = new Prisma.Decimal(0);
  const requests = input.payments?.length ? input.payments : [{
    method: input.paymentMethod, amount: input.paymentMethod === "credit" ? 0 : input.paidAmount ?? total.toNumber(),
    treasuryAccountId: input.treasuryAccountId,
    referenceNumber: input.referenceNumber, voucherNumber: input.voucherNumber, batchNumber: input.batchNumber,
  }];
  if (requests.length > 20) throw new Error("Demasiadas formas de pago.");
  for (const request of requests) {
    assertSalePaymentMethod(request.method);
    // A cheque is a document to be cleared, never cash merely received.
    if (request.method === "check") throw new Error("Registre el cheque en Tesorería contra la cuenta por cobrar; no se reconoce como efectivo hasta su cobro.");
    const value = salePaymentMoney(request.amount, "El pago", true);
    if (request.method === "credit") declaredCredit = declaredCredit.plus(value);
    const amount = request.method === "credit" ? new Prisma.Decimal(0) : value;
    if (request.method !== "credit" && amount.isZero() && requests.length > 1) throw new Error("Cada cobro combinado debe ser mayor que cero.");
    payments.push({
      method: request.method, amount,
      treasuryAccountId: paymentText(request.treasuryAccountId, "La cuenta"),
      referenceNumber: request.method === "credit" ? undefined : paymentText(request.referenceNumber, "La referencia"),
      batchNumber: request.method === "credit" ? undefined : paymentText(request.batchNumber, "El lote"),
      voucherNumber: request.method === "credit" ? undefined : paymentText(request.voucherNumber, "El comprobante"),
      dueDate: paymentDate(request.dueDate),
    });
  }
  const paid = payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  if (paid.gt(total) || paid.plus(declaredCredit).gt(total)) throw new Error("El total de pagos supera el total de la factura.");
  const cash = payments.filter((payment) => payment.method === "cash").reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
  const cashReceived = input.cashReceived === undefined ? cash : salePaymentMoney(input.cashReceived, "El efectivo recibido", true);
  if (cash.isZero() && cashReceived.gt(0)) throw new Error("El efectivo recibido requiere un cobro en efectivo.");
  if (cashReceived.lt(cash)) throw new Error("El efectivo recibido no alcanza para el cobro en efectivo.");
  return { payments, paid, cashReceived, change: cashReceived.minus(cash) };
}

/** Advance application settles debt without pretending another money receipt. */
export function settledSaleAmount(payments: Array<{ method: string; amount: Prisma.Decimal; reversedAt?: Date | null }>) {
  return payments.filter((payment) => payment.method !== "credit" && !payment.reversedAt)
    .reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
}

/** Legacy advance applications are authoritative; positive credit placeholders alone are not receipts. */
export async function settledDocumentAmount(tx: Prisma.TransactionClient, tenantId: string, kind: "SALE" | "PURCHASE", documentId: string,
  payments: Array<{ method: string; amount: Prisma.Decimal; reversedAt?: Date | null }>) {
  const paid = settledSaleAmount(payments);
  const oldCredit = payments.filter((p) => p.method === "credit" && !p.reversedAt && p.amount.gt(0)).reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0));
  if (oldCredit.isZero()) return paid;
  const applications = await tx.advanceApplication.aggregate({ where: { tenantId, reversedAt: null,
    ...(kind === "SALE" ? { salePaymentId: null } : { purchasePaymentId: null }),
    obligation: { tenantId, ...(kind === "SALE" ? { saleId: documentId } : { purchaseDocumentId: documentId }) },
  }, _sum: { amount: true } });
  const legacyApplied = applications._sum.amount ?? new Prisma.Decimal(0);
  if (legacyApplied.gt(oldCredit)) throw new Error("Los anticipos históricos requieren conciliación de sus aplicaciones antes de operar.");
  return paid.plus(legacyApplied);
}

export function saleRequestKey(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{8,120}$/.test(value)) throw new Error("Clave de operación no válida.");
  return value;
}

export function saleRequestFingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
