import "@/lib/security/server-only";
import type { TreasuryMovement } from "@prisma/client";
import { getPrismaClient } from "@/lib/db/prisma";
import { getEcuadorSriDateParts } from "../sri-ecuador-date";
import {
  accountBalance,
  audit,
  financialTransaction,
  lock,
  type Actor,
} from "./db";
import {
  amount,
  date,
  dec,
  id,
  nextDay,
  signed,
  total,
  TreasuryError,
  text,
} from "./domain";
import { previewStatement, type ImportRow } from "./imports";

function calendarDay(value: Date) {
  const p = getEcuadorSriDateParts(value);
  return Date.parse(`${p.year}-${p.month}-${p.day}T00:00:00Z`);
}

// A single actual receipt/payment may be allocated across several documents.
// Reconcile its whole group against one bank line without fabricating receipts.
function groupedMovements(movements: TreasuryMovement[]) {
  const groups = new Map<string, TreasuryMovement>();
  for (const movement of movements) {
    const key = JSON.stringify([movement.accountId, movement.direction, movement.transferGroupId ?? movement.id]);
    const previous = groups.get(key);
    groups.set(key, previous ? { ...previous, amount: previous.amount.plus(movement.amount) } : { ...movement });
  }
  return [...groups.values()];
}
export function matchCandidates(
  line: {
    amount: { toString(): string };
    direction: string;
    date: Date;
    reference: string | null;
  },
  movements: {
    id: string;
    amount: { toString(): string };
    direction: string;
    date: Date;
    reference: string | null;
  }[],
  tolerance: number,
) {
  const reference = (value: string | null) => value?.trim().toUpperCase() ?? "";
  const candidates = movements
    .filter(
      (m) =>
        m.direction === line.direction &&
        dec(m.amount.toString()).eq(line.amount.toString()) &&
        Math.abs(calendarDay(m.date) - calendarDay(line.date)) <=
          tolerance * 86400000,
    )
    .map((m) => ({
      id: m.id,
      date: m.date,
      reference: m.reference,
      exact:
        calendarDay(m.date) === calendarDay(line.date) &&
        !!reference(line.reference) &&
        reference(m.reference) === reference(line.reference),
    }));
  const exactCount = candidates.filter((c) => c.exact).length;
  return candidates.map((c) => ({
    ...c,
    match: c.exact && exactCount === 1 ? "EXACT" : "POSSIBLE",
  }));
}
export async function createReconciliation(
  actor: Actor,
  input: Record<string, unknown>,
) {
  return financialTransaction(async (tx) => {
    const bankAccountId = id(input.accountId),
      periodStart = date(input.periodStart),
      periodEnd = nextDay(date(input.periodEnd));
    if (
      periodStart >= periodEnd ||
      periodEnd.getTime() - periodStart.getTime() > 366 * 86400000
    )
      throw new TreasuryError("Período bancario inválido; máximo un año.");
    await lock(tx, "TreasuryAccount", actor.tenantId, [bankAccountId]);
    if (
      !(await tx.treasuryAccount.findFirst({
        where: {
          id: bankAccountId,
          tenantId: actor.tenantId,
          type: "BANK",
          active: true,
        },
      }))
    )
      throw new TreasuryError("Banco no disponible.");
    if (
      await tx.bankReconciliation.count({
        where: {
          tenantId: actor.tenantId,
          bankAccountId,
          status: { not: "CANCELLED" },
          periodStart: { lt: periodEnd },
          periodEnd: { gt: periodStart },
        },
      })
    )
      throw new TreasuryError(
        "Existe una conciliación que se superpone con este período.",
        409,
      );
    const systemOpeningBalance = await accountBalance(
        tx,
        actor.tenantId,
        bankAccountId,
        periodStart,
      ),
      systemClosingBalance = await accountBalance(
        tx,
        actor.tenantId,
        bankAccountId,
        periodEnd,
      );
    const statementOpeningBalance = amount(
        input.statementOpeningBalance,
        true,
        true,
      ),
      statementClosingBalance = amount(
        input.statementClosingBalance,
        true,
        true,
      );
    const dateToleranceDays = Number(input.dateToleranceDays ?? 2);
    if (
      !Number.isInteger(dateToleranceDays) ||
      dateToleranceDays < 0 ||
      dateToleranceDays > 7
    )
      throw new TreasuryError("Tolerancia de fecha inválida.");
    const reconciliation = await tx.bankReconciliation.create({
      data: {
        tenantId: actor.tenantId,
        bankAccountId,
        periodStart,
        periodEnd,
        dateToleranceDays,
        statementOpeningBalance,
        statementClosingBalance,
        systemOpeningBalance,
        systemClosingBalance,
        difference: statementClosingBalance.minus(systemClosingBalance),
        createdByUserId: actor.userId,
      },
    });
    await audit(
      tx,
      actor,
      "reconciliation_created",
      "BankReconciliation",
      reconciliation.id,
    );
    return reconciliation;
  });
}
export async function statementPreview(
  tenantId: string,
  reconciliationId: string,
  rows: ImportRow[],
) {
  const db = getPrismaClient();
  const reconciliation = await db.bankReconciliation.findFirst({
    where: {
      id: reconciliationId,
      tenantId,
      status: { in: ["DRAFT", "IN_PROGRESS"] },
    },
  });
  if (!reconciliation)
    throw new TreasuryError("Conciliación no disponible.", 404);
  return previewStatement(
    rows,
    reconciliation.periodStart,
    reconciliation.periodEnd,
  );
}
export async function importStatement(
  actor: Actor,
  reconciliationId: string,
  rows: ImportRow[],
) {
  return financialTransaction(async (tx) => {
    await lock(tx, "BankReconciliation", actor.tenantId, [reconciliationId]);
    const reconciliation = await tx.bankReconciliation.findFirst({
      where: {
        id: reconciliationId,
        tenantId: actor.tenantId,
        status: { in: ["DRAFT", "IN_PROGRESS"] },
      },
    });
    if (!reconciliation) throw new TreasuryError("Conciliación no disponible.");
    const preview = previewStatement(
      rows,
      reconciliation.periodStart,
      reconciliation.periodEnd,
    );
    if (!preview.valid)
      throw new TreasuryError(
        preview.errors.map((e) => `Fila ${e.row}: ${e.message}`).join("; "),
      );
    const result = await tx.bankStatementLine.createMany({
      data: preview.lines.map((line) => ({
        ...line,
        tenantId: actor.tenantId,
        bankAccountId: reconciliation.bankAccountId,
        reconciliationId,
      })),
      skipDuplicates: true,
    });
    await tx.bankReconciliation.update({
      where: { id: reconciliation.id },
      data: { status: "IN_PROGRESS" },
    });
    await audit(
      tx,
      actor,
      "statement_imported",
      "BankReconciliation",
      reconciliation.id,
      { imported: result.count, skipped: rows.length - result.count },
    );
    return { imported: result.count, skipped: rows.length - result.count };
  });
}
export async function reconciliationDetail(
  tenantId: string,
  reconciliationId: string,
  page: number,
  pageSize: number,
) {
  const db = getPrismaClient();
  const reconciliation = await db.bankReconciliation.findFirst({
    where: { id: reconciliationId, tenantId },
    include: { bankAccount: true },
  });
  if (!reconciliation)
    throw new TreasuryError("Conciliación no encontrada.", 404);
  const [lines, count, movements] = await Promise.all([
    db.bankStatementLine.findMany({
      where: { tenantId, reconciliationId },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.bankStatementLine.count({ where: { tenantId, reconciliationId } }),
    db.treasuryMovement.findMany({
      where: {
        tenantId,
        accountId: reconciliation.bankAccountId,
        status: "CONFIRMED",
        date: {
          gte: new Date(
            reconciliation.periodStart.getTime() -
              reconciliation.dateToleranceDays * 86400000,
          ),
          lt: new Date(
            reconciliation.periodEnd.getTime() +
              reconciliation.dateToleranceDays * 86400000,
          ),
        },
        statementLine: { is: null },
      },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    }),
  ]);
  return {
    reconciliation,
    items: lines.map((line) => ({
      ...line,
      candidates:
        line.status === "UNMATCHED"
          ? matchCandidates(line, groupedMovements(movements), reconciliation.dateToleranceDays)
          : [],
    })),
    total: count,
    page,
    pageSize,
    totalPages: Math.ceil(count / pageSize),
  };
}
export async function confirmMatch(
  actor: Actor,
  input: Record<string, unknown>,
) {
  return financialTransaction(async (tx) => {
    const lineId = id(input.lineId),
      movementId = id(input.movementId);
    const candidate = await tx.bankStatementLine.findFirst({
      where: { id: lineId, tenantId: actor.tenantId },
    });

    if (!candidate) {
      throw new TreasuryError("Línea no encontrada.", 404);
    }

    await lock(tx, "BankReconciliation", actor.tenantId, [
      candidate.reconciliationId,
    ]);

    await lock(tx, "BankStatementLine", actor.tenantId, [lineId]);
    const line = await tx.bankStatementLine.findFirst({
      where: { id: lineId, tenantId: actor.tenantId },
      include: { reconciliation: true },
    });
    if (!line || !["DRAFT", "IN_PROGRESS"].includes(line.reconciliation.status))
      throw new TreasuryError("Línea no disponible.");
    if (line.matchedMovementId === movementId) return line;
    if (line.status !== "UNMATCHED")
      throw new TreasuryError("La línea ya está conciliada.", 409);
    await lock(tx, "TreasuryAccount", actor.tenantId, [line.bankAccountId]);
    await lock(tx, "TreasuryMovement", actor.tenantId, [movementId]);
    const movement = await tx.treasuryMovement.findFirst({
      where: {
        id: movementId,
        tenantId: actor.tenantId,
        accountId: line.bankAccountId,
        status: "CONFIRMED",
        statementLine: { is: null },
      },
    });
    const group = movement?.transferGroupId ? await tx.treasuryMovement.findMany({ where: { tenantId: actor.tenantId, accountId: line.bankAccountId, transferGroupId: movement.transferGroupId, direction: movement.direction, status: "CONFIRMED" }, include: { statementLine: true } }) : [];
    if (group.some((member) => member.statementLine)) throw new TreasuryError("La operación bancaria agrupada ya tiene una vinculación.", 409);
    if (
      !movement ||
      !matchCandidates(line, group.length ? groupedMovements(group) : [movement], line.reconciliation.dateToleranceDays)
        .length
    )
      throw new TreasuryError(
        "El movimiento no coincide o ya fue conciliado.",
        409,
      );
    const movementIds = group.length
      ? group.map(member => member.id)
      : [movement.id];

    const updated = await tx.treasuryMovement.updateMany({
      where: {
        tenantId: actor.tenantId,
        accountId: line.bankAccountId,
        id: { in: movementIds },
        status: "CONFIRMED",
      },
      data: { status: "RECONCILED" },
    });

    if (updated.count !== movementIds.length) {
      throw new TreasuryError(
        "Los movimientos cambiaron durante la conciliación.", 409
      );
    }
    const matched = await tx.bankStatementLine.update({
      where: { id: line.id },
      data: { status: "MATCHED", matchedMovementId: movement.id },
    });
    await audit(tx, actor, "statement_matched", "BankStatementLine", line.id, {
      movementId,
      movementIds,
    });
    return matched;
  });
}
export async function completeReconciliation(
  actor: Actor,
  reconciliationId: string,
) {
  return financialTransaction(async (tx) => {
    await lock(tx, "BankReconciliation", actor.tenantId, [reconciliationId]);
    const reconciliation = await tx.bankReconciliation.findFirst({
      where: { id: reconciliationId, tenantId: actor.tenantId },
    });
    if (!reconciliation)
      throw new TreasuryError("Conciliación no encontrada.", 404);
    if (reconciliation.status === "COMPLETED") return reconciliation;
    if (reconciliation.status === "CANCELLED")
      throw new TreasuryError("Conciliación cancelada.");
    await lock(tx, "TreasuryAccount", actor.tenantId, [
      reconciliation.bankAccountId,
    ]);
    const lines = await tx.bankStatementLine.findMany({
      where: { tenantId: actor.tenantId, reconciliationId },
    });
    if (lines.some((l) => l.status !== "MATCHED"))
      throw new TreasuryError("Hay líneas bancarias sin conciliar.");
    const statementCalculated = reconciliation.statementOpeningBalance.plus(
      total(lines.map((l) => signed(l.direction, l.amount))),
    );
    if (!statementCalculated.eq(reconciliation.statementClosingBalance))
      throw new TreasuryError(
        "Las líneas importadas no cuadran con los saldos del estado de cuenta.",
      );
    const unmatched = await tx.treasuryMovement.findMany({
      where: {
        tenantId: actor.tenantId,
        accountId: reconciliation.bankAccountId,
        date: { gte: reconciliation.periodStart, lt: reconciliation.periodEnd },
        status: { in: ["CONFIRMED", "RECONCILED"] },
        OR: [
          { statementLine: { is: null } },
          {
            statementLine: {
              is: { reconciliationId: { not: reconciliationId } },
            },
          },
        ],
      },
      include: {
        statementLine: true,
        reversal: { include: { statementLine: true } },
        reversalOf: { include: { statementLine: true } },
      },
    });
    const internalOffsetPairs = new Set<string>();
    const matchedMovements = await tx.treasuryMovement.findMany({ where: { tenantId: actor.tenantId, accountId: reconciliation.bankAccountId, id: { in: lines.map((line) => line.matchedMovementId).filter((id): id is string => !!id) } } });
    const coveredGroups = new Set(matchedMovements.filter((m) => m.transferGroupId).map((m) => `${m.transferGroupId}:${m.direction}`));
    const unresolved = unmatched.filter((movement) => {
      if (movement.transferGroupId && coveredGroups.has(`${movement.transferGroupId}:${movement.direction}`)) return false;
      if (movement.statementLine) return true;
      const other =
        movement.sourceType === "REVERSAL" &&
        movement.reversalOf?.sourceType === "MANUAL"
          ? movement.reversalOf
          : movement.sourceType === "MANUAL"
            ? movement.reversal
            : null;
      if (
        other &&
        !other.statementLine &&
        other.accountId === movement.accountId &&
        other.amount.eq(movement.amount) &&
        other.direction !== movement.direction &&
        ["CONFIRMED", "RECONCILED"].includes(other.status) &&
        other.date >= reconciliation.periodStart &&
        other.date < reconciliation.periodEnd
      ) {
        internalOffsetPairs.add([movement.id, other.id].sort().join(":"));
        return false;
      }
      return true;
    });
    if (unresolved.length)
      throw new TreasuryError(
        "Hay movimientos del sistema pendientes de conciliar en este período.",
      );
    const systemOpeningBalance = await accountBalance(
        tx,
        actor.tenantId,
        reconciliation.bankAccountId,
        reconciliation.periodStart,
      ),
      systemClosingBalance = await accountBalance(
        tx,
        actor.tenantId,
        reconciliation.bankAccountId,
        reconciliation.periodEnd,
      ),
      difference =
        reconciliation.statementClosingBalance.minus(systemClosingBalance);
    if (
      !difference.isZero() ||
      !systemOpeningBalance.eq(reconciliation.statementOpeningBalance)
    )
      throw new TreasuryError(
        "Los saldos de apertura/cierre difieren entre el banco y el sistema.",
      );
    const result = await tx.bankReconciliation.update({
      where: { id: reconciliation.id },
      data: {
        status: "COMPLETED",
        systemOpeningBalance,
        systemClosingBalance,
        difference,
        completedAt: new Date(),
      },
    });
    await audit(
      tx,
      actor,
      "reconciliation_completed",
      "BankReconciliation",
      result.id,
      { internalOffsetPairs: [...internalOffsetPairs] },
    );
    return result;
  });
}

export async function unmatchStatement(actor: Actor, input: Record<string, unknown>) {
  const lineId = id(input.lineId), reason = text(input.reason, "Motivo de corrección")!;
  return financialTransaction(async (tx) => {
    const candidate = await tx.bankStatementLine.findFirst({ where: { id: lineId, tenantId: actor.tenantId } });
    if (!candidate) throw new TreasuryError("Línea no encontrada.", 404);
    await lock(tx, "BankReconciliation", actor.tenantId, [candidate.reconciliationId]);
    await lock(tx, "BankStatementLine", actor.tenantId, [lineId]);
    const line = await tx.bankStatementLine.findFirstOrThrow({ where: { id: lineId, tenantId: actor.tenantId }, include: { reconciliation: true } });
    if (!["DRAFT", "IN_PROGRESS"].includes(line.reconciliation.status)) throw new TreasuryError("La conciliación histórica está cerrada.", 409);
    if (!line.matchedMovementId) return line;
    const previous = line.matchedMovementId;

    await lock(tx, "TreasuryAccount", actor.tenantId, [
      line.bankAccountId,
    ]);

    const movement = await tx.treasuryMovement.findFirst({
      where: {
        id: previous,
        tenantId: actor.tenantId,
        accountId: line.bankAccountId,
        status: "RECONCILED",
      },
    });

    if (!movement) {
      throw new TreasuryError(
        "El movimiento conciliado no está disponible.", 409
      );
    }

    const group = movement.transferGroupId
      ? await tx.treasuryMovement.findMany({
          where: {
            tenantId: actor.tenantId,
            accountId: line.bankAccountId,
            transferGroupId: movement.transferGroupId,
            direction: movement.direction,
            status: "RECONCILED",
          },
          include: { statementLine: true },
        })
      : [];

    if (group.some(member =>
      member.statementLine && member.statementLine.id !== line.id
    )) {
      throw new TreasuryError(
        "El grupo contiene otra conciliación vinculada.", 409
      );
    }

    const movementIds = group.length
      ? group.map(member => member.id)
      : [movement.id];

    await lock(tx, "TreasuryMovement", actor.tenantId, movementIds);

    const restored = await tx.treasuryMovement.updateMany({
      where: {
        tenantId: actor.tenantId,
        accountId: line.bankAccountId,
        id: { in: movementIds },
        status: "RECONCILED",
      },
      data: { status: "CONFIRMED" },
    });

    if (restored.count !== movementIds.length) {
      throw new TreasuryError(
        "No se pudo restaurar el grupo bancario.", 409
      );
    }

    const result = await tx.bankStatementLine.update({ where: { id: lineId, tenantId: actor.tenantId }, data: { matchedMovementId: null, status: "UNMATCHED" } });
    await audit(tx, actor, "statement_unmatched", "BankStatementLine", lineId, { previousMovementId: previous, movementIds, reason });
    return result;
  });
}
