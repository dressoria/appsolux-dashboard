import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma, AccountingSourceType, AccountingJournalEntryStatus } from "@prisma/client";

export type JournalLineInput = {
  accountId: string;
  description?: string;
  debit: string;
  credit: string;
  costCenterId?: string;
  projectId?: string;
  counterpartyType?: string;
  counterpartyId?: string;
  reference?: string;
};

export type CreateJournalEntryInput = {
  date: Date;
  description: string;
  sourceType?: AccountingSourceType;
  sourceId?: string;
  lines: JournalLineInput[];
};

function validateLines(lines: JournalLineInput[]) {
  if (lines.length < 2) {
    throw new Error("Un asiento contable requiere al menos 2 líneas");
  }

  let totalDebit = new Decimal(0);
  let totalCredit = new Decimal(0);

  for (const line of lines) {
    const debit = new Decimal(line.debit || "0");
    const credit = new Decimal(line.credit || "0");

    if (!debit.isFinite() || !credit.isFinite()) {
      throw new Error("Los importes contables deben ser números finitos.");
    }

    if (debit.decimalPlaces() > 2 || credit.decimalPlaces() > 2) {
      throw new Error("Los importes contables admiten máximo dos decimales.");
    }

    const maximum = new Decimal("999999999999.99");

    if (debit.greaterThan(maximum) || credit.greaterThan(maximum)) {
      throw new Error("El importe supera la capacidad contable permitida.");
    }

    if (debit.isNegative() || credit.isNegative()) {
      throw new Error("Los valores de débito y crédito no pueden ser negativos");
    }
    if (debit.greaterThan(0) && credit.greaterThan(0)) {
      throw new Error("Una línea no puede tener débito y crédito simultáneamente");
    }
    if (debit.isZero() && credit.isZero()) {
      throw new Error("Una línea debe tener débito o crédito");
    }

    totalDebit = totalDebit.plus(debit);
    totalCredit = totalCredit.plus(credit);
  }

  const maximum = new Decimal("999999999999.99");

  if (totalDebit.greaterThan(maximum) ||
      totalCredit.greaterThan(maximum)) {
    throw new Error("El total del asiento supera el máximo permitido.");
  }

  if (!totalDebit.equals(totalCredit)) {
    throw new Error(
      `El asiento no cuadra: débito=${totalDebit.toFixed(2)}, crédito=${totalCredit.toFixed(2)}`,
    );
  }

  return { totalDebit, totalCredit };
}

export async function createJournalEntry(
  tenantId: string,
  data: CreateJournalEntryInput,
  createdByUserId: string,
) {
  const { totalDebit, totalCredit } = validateLines(data.lines);
  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    // Different sales can be cancelled concurrently in the same tenant.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;

    const sourceType = data.sourceType ?? "MANUAL";
    const closedPeriod = await tx.accountingPeriod.findFirst({
      where: {
        tenantId,
        year: data.date.getUTCFullYear(),
        month: { in: [0, data.date.getUTCMonth() + 1] },
        status: { in: ["CLOSED", "LOCKED"] },
      },
    });
    if (closedPeriod) throw new Error("El período contable está cerrado o bloqueado.");

    if (sourceType === "MANUAL") {
      const accountIds = [...new Set(data.lines.map(line => line.accountId))];
      const validAccounts = await tx.accountingAccount.count({
        where: {
          id: { in: accountIds },
          tenantId,
          active: true,
          allowsPosting: true,
          isGroup: false,
          plan: { status: "ACTIVE", tenantId },
        },
      });
      if (validAccounts !== accountIds.length) {
        throw new Error("Existen cuentas inválidas o que no pertenecen a la empresa.");
      }
    }
    const number = await (async () => {
      const last = await tx.accountingJournalEntry.findFirst({
        where: { tenantId, number: { gte: "ASICOM-", lt: "ASICON" } },
        orderBy: { number: "desc" },
        select: { number: true },
      });
      let seq = 1;
      if (last) {
        const parts = last.number.split("-");
        const num = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(num)) seq = num + 1;
      }
      return `ASICOM-${String(seq).padStart(9, "0")}`;
    })();

    const entry = await tx.accountingJournalEntry.create({
      data: {
        tenantId,
        number,
        date: data.date,
        description: data.description,
        sourceType: data.sourceType ?? "MANUAL",
        sourceId: data.sourceId ?? null,
        status: "DRAFT",
        totalDebit,
        totalCredit,
        createdByUserId,
      },
    });

    await tx.accountingJournalLine.createMany({
      data: data.lines.map((line) => ({
        tenantId,
        entryId: entry.id,
        accountId: line.accountId,
        description: line.description ?? null,
        debit: new Decimal(line.debit || "0"),
        credit: new Decimal(line.credit || "0"),
        costCenterId: line.costCenterId ?? null,
        projectId: line.projectId ?? null,
        counterpartyType: line.counterpartyType ?? null,
        counterpartyId: line.counterpartyId ?? null,
        reference: line.reference ?? null,
      })),
    });

    return tx.accountingJournalEntry.findUnique({
      where: { id: entry.id },
      include: {
        lines: {
          include: { account: { select: { id: true, code: true, name: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  });
}


async function validateManualDraft(
  tx: Prisma.TransactionClient,
  tenantId: string,
  date: Date,
  lines: JournalLineInput[],
) {
  if (!Number.isFinite(date.getTime())) {
    throw new Error("Fecha contable inválida.");
  }

  const totals = validateLines(lines);
  const accountIds = [...new Set(lines.map(line => line.accountId))];

  const validAccounts = await tx.accountingAccount.count({
    where: {
      id: { in: accountIds },
      tenantId,
      active: true,
      allowsPosting: true,
      isGroup: false,
      plan: { status: "ACTIVE", tenantId },
    },
  });

  if (validAccounts !== accountIds.length) {
    throw new Error("El asiento contiene cuentas no disponibles.");
  }

  const period = await tx.accountingPeriod.findFirst({
    where: {
      tenantId,
      year: date.getUTCFullYear(),
      month: { in: [0, date.getUTCMonth() + 1] },
      status: { in: ["CLOSED", "LOCKED"] },
    },
  });

  if (period) {
    throw new Error("El período contable está cerrado.");
  }

  return totals;
}

export async function updateJournalDraft(
  tenantId: string,
  entryId: string,
  data: {
    date: Date;
    description: string;
    expectedUpdatedAt: string;
    lines: (JournalLineInput & { id?: string })[];
  },
  actorUserId: string,
) {
  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;

    const entry = await tx.accountingJournalEntry.findFirst({
      where: { id: entryId, tenantId },
      include: { lines: true },
    });

    if (!entry || entry.status !== "DRAFT" ||
        entry.sourceType !== "MANUAL") {
      throw new Error("Solo se pueden editar borradores manuales.");
    }

    if (entry.updatedAt.toISOString() !== data.expectedUpdatedAt) {
      throw new Error("El asiento cambió. Actualiza la página.");
    }

    const previousPeriod = await tx.accountingPeriod.findFirst({
      where: {
        tenantId,
        year: entry.date.getUTCFullYear(),
        month: { in: [0, entry.date.getUTCMonth() + 1] },
        status: { in: ["CLOSED", "LOCKED"] },
      },
    });

    if (previousPeriod) {
      throw new Error("El período original está cerrado.");
    }

    if (!data.description.trim() ||
        data.description.length > 500 ||
        data.lines.length > 100) {
      throw new Error("Datos del asiento inválidos.");
    }

    const totals = await validateManualDraft(
      tx, tenantId, data.date, data.lines,
    );

    const existingLines = new Map(
      entry.lines.map(line => [line.id, line]),
    );

    const retainedIds = data.lines
      .map(line => line.id)
      .filter((id): id is string => Boolean(id));

    if (
      new Set(retainedIds).size !== retainedIds.length ||
      retainedIds.some(id => !existingLines.has(id))
    ) {
      throw new Error("Las líneas no corresponden al asiento.");
    }

    await tx.accountingJournalLine.deleteMany({
      where: {
        tenantId,
        entryId,
        id: { notIn: retainedIds },
      },
    });

    for (const line of data.lines) {
      const values = {
        accountId: line.accountId,
        description: line.description ?? null,
        debit: new Decimal(line.debit),
        credit: new Decimal(line.credit),
        costCenterId: line.costCenterId ?? null,
        projectId: line.projectId ?? null,
      };

      if (line.id) {
        await tx.accountingJournalLine.update({
          where: { id: line.id, tenantId, entryId },
          data: values,
        });
      } else {
        await tx.accountingJournalLine.create({
          data: { ...values, tenantId, entryId },
        });
      }
    }

    const updated = await tx.accountingJournalEntry.update({
      where: { id: entryId, tenantId, status: "DRAFT" },
      data: {
        date: data.date,
        description: data.description.trim(),
        ...totals,
      },
      include: {
        lines: {
          include: {
            account: {
              select: { id: true, code: true, name: true },
            },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId,
        userId: actorUserId,
        action: "accounting.journal_draft_updated",
        entityType: "AccountingJournalEntry",
        entityId: entryId,
        metadata: {
          previousDate: entry.date.toISOString(),
          previousDescription: entry.description,
          previousDebit: entry.totalDebit.toString(),
          previousCredit: entry.totalCredit.toString(),
          nextDate: data.date.toISOString(),
          nextDescription: data.description.trim(),
          nextDebit: totals.totalDebit.toString(),
          nextCredit: totals.totalCredit.toString(),
        },
      },
    });

    return updated;
  });
}

export async function postJournalEntry(
  tenantId: string,
  entryId: string,
  postedByUserId: string,
) {
  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;

    const entry = await tx.accountingJournalEntry.findFirst({
      where: { id: entryId, tenantId },
      include: { lines: true },
    });

    if (!entry) throw new Error("Asiento no encontrado");

    if (entry.status !== "DRAFT" ||
        entry.sourceType !== "MANUAL") {
      throw new Error(
        "Solo se pueden contabilizar borradores manuales."
      );
    }

    const totals = await validateManualDraft(
      tx,
      tenantId,
      entry.date,
      entry.lines.map(line => ({
        accountId: line.accountId,
        debit: line.debit.toString(),
        credit: line.credit.toString(),
      })),
    );

    return tx.accountingJournalEntry.update({
      where: { id: entryId, tenantId, status: "DRAFT" },
      data: {
        ...totals,
        status: "POSTED",
        postedByUserId,
        postedAt: new Date(),
      },
    });
  });
}

export async function reverseJournalEntry(
  tenantId: string,
  entryId: string,
  reversedByUserId: string,
  reversalDate: Date,
  transaction?: Prisma.TransactionClient,
  reason?: string,
) {
  const reverse = async (tx: Prisma.TransactionClient) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;
    await tx.$queryRaw`SELECT "id" FROM "AccountingJournalEntry" WHERE "id"=${entryId} AND "tenantId"=${tenantId} FOR UPDATE`;
    const entry = await tx.accountingJournalEntry.findFirst({
      where: { id: entryId, tenantId },
      include: { lines: true },
    });

    if (!entry) throw new Error("Asiento no encontrado");
    if (entry.status !== "POSTED") throw new Error("Solo se pueden reversar asientos contabilizados");

    if (!Number.isFinite(reversalDate.getTime()) ||
        reversalDate.getTime() < entry.date.getTime()) {
      throw new Error("Fecha de reversión inválida.");
    }

    if (reason !== undefined && entry.sourceType !== "MANUAL") {
      throw new Error("El asiento debe reversarse desde su origen.");
    }

    if (await tx.accountingPeriod.findFirst({
      where: {
        tenantId,
        year: reversalDate.getUTCFullYear(),
        month: { in: [0, reversalDate.getUTCMonth() + 1] },
        status: { in: ["CLOSED", "LOCKED"] },
      },
    })) throw new Error("El período contable de la reversión está cerrado.");

    const reversalLines: JournalLineInput[] = entry.lines.map((line) => ({
      accountId: line.accountId,
      description: `Reversión: ${line.description ?? ""}`,
      debit: line.credit.toString(),
      credit: line.debit.toString(),
      costCenterId: line.costCenterId ?? undefined,
      projectId: line.projectId ?? undefined,
      counterpartyType: line.counterpartyType ?? undefined,
      counterpartyId: line.counterpartyId ?? undefined,
      reference: line.reference ?? undefined,
    }));

    await tx.accountingJournalEntry.update({
      where: { id: entryId, tenantId },
      data: {
        status: "REVERSED",
        reversedByUserId,
        reversedAt: new Date(),
      },
    });

    const last = await tx.accountingJournalEntry.findFirst({
      where: { tenantId, number: { gte: "ASICOM-", lt: "ASICON" } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    let seq = 1;
    if (last) {
      const parts = last.number.split("-");
      const num = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(num)) seq = num + 1;
    }
    const number = `ASICOM-${String(seq).padStart(9, "0")}`;

    const reversal = await tx.accountingJournalEntry.create({
      data: {
        tenantId,
        number,
        date: reversalDate,
        description: reason
          ? `Reversión de ${entry.number}: ${reason}`
          : `Reversión de ${entry.number}: ${entry.description}`,
        sourceType: "REVERSAL",
        sourceId: entry.id,
        status: "POSTED",
        totalDebit: entry.totalCredit,
        totalCredit: entry.totalDebit,
        reversalOfId: entry.id,
        createdByUserId: reversedByUserId,
        postedByUserId: reversedByUserId,
        postedAt: new Date(),
      },
    });

    await tx.accountingJournalLine.createMany({
      data: reversalLines.map((line) => ({
        tenantId,
        entryId: reversal.id,
        accountId: line.accountId,
        description: line.description ?? null,
        debit: new Decimal(line.debit || "0"),
        credit: new Decimal(line.credit || "0"),
        costCenterId: line.costCenterId ?? null,
        projectId: line.projectId ?? null,
        counterpartyType: line.counterpartyType ?? null,
        counterpartyId: line.counterpartyId ?? null,
        reference: line.reference ?? null,
      })),
    });

    if (reason) {
      await tx.auditLog.create({
        data: {
          tenantId,
          userId: reversedByUserId,
          action: "accounting.journal_reversed",
          entityType: "AccountingJournalEntry",
          entityId: entry.id,
          metadata: {
            reason,
            reversalId: reversal.id,
            reversalDate: reversalDate.toISOString(),
          },
        },
      });
    }

    return reversal;
  };
  return transaction ? reverse(transaction) : getPrismaClient().$transaction(reverse);
}

export async function getJournalEntries(
  tenantId: string,
  filters: {
    status?: AccountingJournalEntryStatus;
    dateFrom?: Date;
    dateTo?: Date;
    sourceType?: AccountingSourceType;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const prisma = getPrismaClient();
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;

  const where: Record<string, unknown> = { tenantId };
  if (filters.status) where.status = filters.status;
  if (filters.sourceType) where.sourceType = filters.sourceType;
  if (filters.dateFrom || filters.dateTo) {
    where.date = {
      ...(filters.dateFrom && { gte: filters.dateFrom }),
      ...(filters.dateTo && { lte: filters.dateTo }),
    };
  }
  if (filters.search) {
    where.OR = [
      { number: { contains: filters.search, mode: "insensitive" } },
      { description: { contains: filters.search, mode: "insensitive" } },
    ];
  }

  const [entries, total] = await Promise.all([
    prisma.accountingJournalEntry.findMany({
      where,
      include: {
        lines: {
          include: {
            account: { select: { id: true, code: true, name: true } },
            costCenter: { select: { id: true, code: true, name: true, type: true } },
            project: { select: { id: true, code: true, name: true, type: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ date: "desc" }, { number: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.accountingJournalEntry.count({ where }),
  ]);

  return { entries, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function getJournalEntryById(tenantId: string, entryId: string) {
  const prisma = getPrismaClient();
  return prisma.accountingJournalEntry.findFirst({
    where: { id: entryId, tenantId },
    include: {
      lines: {
        include: {
          account: { select: { id: true, code: true, name: true } },
          costCenter: { select: { id: true, code: true, name: true, type: true } },
          project: { select: { id: true, code: true, name: true, type: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function createOpeningBalanceEntry(
  tenantId: string,
  year: number,
  lines: JournalLineInput[],
  createdByUserId: string,
) {
  if (!Number.isInteger(year) || year < 1900 || year > 9999) {
    throw new Error("Ejercicio contable inválido.");
  }

  const { totalDebit, totalCredit } = validateLines(lines);
  const prisma = getPrismaClient();
  const sourceId = `opening-${year}`;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('accounting-journal-number'))::text`;
    const existing = await tx.accountingJournalEntry.findFirst({
      where: { tenantId, sourceType: "OPENING", sourceId },
    });

    if (existing) {
      throw new Error("Ya existe un asiento de apertura para este año.");
    }

    const blocked = await tx.accountingPeriod.findFirst({
      where: {
        tenantId,
        year,
        month: { in: [0, 1] },
        status: { in: ["CLOSED", "LOCKED"] },
      },
    });

    if (blocked) {
      throw new Error("El período de apertura está cerrado.");
    }

    const ids = [...new Set(lines.map(line => line.accountId))];

    const accounts = await tx.accountingAccount.count({
      where: {
        id: { in: ids },
        tenantId,
        active: true,
        allowsPosting: true,
        isGroup: false,
        rootType: { in: ["ASSET", "LIABILITY", "EQUITY"] },
        plan: { tenantId, status: "ACTIVE" },
      },
    });

    if (accounts !== ids.length) {
      throw new Error("El asiento de apertura contiene cuentas inválidas.");
    }

    const centers = [...new Set(
      lines.map(line => line.costCenterId)
        .filter((id): id is string => Boolean(id))
    )];

    if (centers.length) {
      const validCenters = await tx.accountingCostCenter.count({
        where: {
          tenantId,
          id: { in: centers },
          active: true,
        },
      });

      if (validCenters !== centers.length) {
        throw new Error("Centros de costo inválidos.");
      }
    }

    const last = await tx.accountingJournalEntry.findFirst({
      where: { tenantId, number: { gte: "ASICOM-", lt: "ASICON" } },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    let seq = 1;
    if (last) {
      const parts = last.number.split("-");
      const num = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(num)) seq = num + 1;
    }
    const number = `ASICOM-${String(seq).padStart(9, "0")}`;

    const entry = await tx.accountingJournalEntry.create({
      data: {
        tenantId,
        number,
        date: new Date(Date.UTC(year, 0, 1)),
        description: `Saldos iniciales del ejercicio ${year}`,
        sourceType: "OPENING",
        sourceId,
        status: "POSTED",
        totalDebit,
        totalCredit,
        createdByUserId,
        postedByUserId: createdByUserId,
        postedAt: new Date(),
      },
    });

    await tx.accountingJournalLine.createMany({
      data: lines.map((line) => ({
        tenantId,
        entryId: entry.id,
        accountId: line.accountId,
        description: line.description ?? null,
        debit: new Decimal(line.debit || "0"),
        credit: new Decimal(line.credit || "0"),
        costCenterId: line.costCenterId ?? null,
        projectId: line.projectId ?? null,
        counterpartyType: line.counterpartyType ?? null,
        counterpartyId: line.counterpartyId ?? null,
        reference: line.reference ?? null,
      })),
    });

    return tx.accountingJournalEntry.findUnique({
      where: { id: entry.id },
      include: {
        lines: {
          include: { account: { select: { id: true, code: true, name: true } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
  });
}
