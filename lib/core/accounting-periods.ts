import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingPeriodStatus } from "@prisma/client";

export async function getPeriods(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.accountingPeriod.findMany({
    where: { tenantId },
    orderBy: [{ year: "desc" }, { month: "asc" }],
  });
}

export async function getPeriodByYearMonth(
  tenantId: string,
  year: number,
  month: number | null,
) {
  const prisma = getPrismaClient();
  return prisma.accountingPeriod.findFirst({
    where: { tenantId, year, month: month ?? 0 },
  });
}

export async function ensurePeriodOpen(tenantId: string, date: Date) {
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Fecha contable inválida.");
  }

  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;

  const prisma = getPrismaClient();
  const period = await prisma.accountingPeriod.findFirst({
    where: {
      tenantId,
      year,
      OR: [{ month }, { month: 0 }],
      status: { in: ["CLOSED", "LOCKED"] },
    },
  });

  if (period) {
    throw new Error(
      `El período ${year}${period.month ? `-${String(period.month).padStart(2, "0")}` : ""} está ${period.status === "LOCKED" ? "bloqueado" : "cerrado"}`,
    );
  }
}


export async function updatePeriodStatus(
  tenantId: string,
  periodId: string,
  status: AccountingPeriodStatus,
  userId: string,
) {
  if (!["OPEN", "CLOSED", "LOCKED"].includes(status)) {
    throw new Error("Estado contable inválido.");
  }

  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;

    const period = await tx.accountingPeriod.findFirst({
      where: { id: periodId, tenantId },
    });

    if (!period) throw new Error("Período no encontrado");

    if (period.status === status) return period;

    if (period.status === "LOCKED") {
      throw new Error("Un período bloqueado no se puede reabrir.");
    }

    if (status === "OPEN") {
      const annual = await tx.accountingPeriod.findFirst({
        where: {
          tenantId,
          year: period.year,
          month: 0,
          status: { in: ["CLOSED", "LOCKED"] },
          id: { not: period.id },
        },
      });

      if (annual) {
        throw new Error("El ejercicio anual está cerrado.");
      }

      const closing = await tx.accountingJournalEntry.findFirst({
        where: {
          tenantId,
          sourceType: "CLOSING",
          sourceId: `closing-${period.year}`,
          status: "POSTED",
        },
      });

      if (closing) {
        throw new Error(
          "Existe un asiento de cierre. Se requiere un procedimiento de reapertura contable."
        );
      }
    }

    if (status === "CLOSED" || status === "LOCKED") {
      const drafts = await tx.accountingJournalEntry.count({
        where: {
          tenantId,
          status: "DRAFT",
          date: {
            gte: period.startDate,
            lte: period.endDate,
          },
        },
      });

      if (drafts > 0) {
        throw new Error(
          `Existen ${drafts} asientos pendientes de contabilizar.`
        );
      }
    }

    const result = await tx.accountingPeriod.update({
      where: { id: periodId, tenantId, status: period.status },
      data: {
        status,
        closedAt: status === "OPEN" ? null : new Date(),
        closedByUserId: status === "OPEN" ? null : userId,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId,
        userId,
        action: status === "OPEN"
          ? "accounting.period_reopened"
          : "accounting.period_status_changed",
        entityType: "AccountingPeriod",
        entityId: periodId,
        metadata: {
          year: period.year,
          month: period.month,
          previousStatus: period.status,
          nextStatus: status,
        },
      },
    });

    return result;
  });
}

export async function createPeriod(
  tenantId: string,
  data: { year: number; month?: number },
) {
  const prisma = getPrismaClient();
  const month = data.month ?? 0;
  if (!Number.isInteger(data.year) || data.year < 1900 || data.year > 9999 ||
      !Number.isInteger(month) || month < 0 || month > 12) {
    throw new Error("Año o mes contable inválido.");
  }
  const startDate =
    month > 0
      ? new Date(Date.UTC(data.year, month - 1, 1))
      : new Date(Date.UTC(data.year, 0, 1));
  const endDate =
    month > 0
      ? new Date(Date.UTC(data.year, month, 0, 23, 59, 59, 999))
      : new Date(Date.UTC(data.year, 11, 31, 23, 59, 59, 999));

  return prisma.accountingPeriod.create({
    data: {
      tenantId,
      year: data.year,
      month,
      startDate,
      endDate,
      status: "OPEN",
    },
  });
}
