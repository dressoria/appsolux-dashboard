import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";

type LedgerFilter = {
  accountId: string;
  dateFrom: Date;
  dateTo: Date;
};

export type LedgerRow = {
  entryId: string;
  entryNumber: string;
  date: Date;
  description: string;
  lineDescription: string | null;
  debit: Decimal;
  credit: Decimal;
  balance: Decimal;
};

export async function getGeneralLedger(
  tenantId: string,
  filter: LedgerFilter,
): Promise<LedgerRow[]> {
  const prisma = getPrismaClient();

  const lines = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      accountId: filter.accountId,
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { gte: filter.dateFrom, lte: filter.dateTo },
      },
    },
    include: {
      entry: { select: { id: true, number: true, date: true, description: true } },
    },
    orderBy: [
      { entry: { date: "asc" } },
      { entry: { number: "asc" } },
      { id: "asc" },
    ],
  });

  const account = await prisma.accountingAccount.findFirst({
    where: { id: filter.accountId, tenantId },
    select: { normalBalance: true },
  });

  if (!account) throw new Error("Cuenta contable no encontrada.");

  const previous = await prisma.accountingJournalLine.aggregate({
    where: {
      tenantId,
      accountId: filter.accountId,
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { lt: filter.dateFrom },
      },
    },
    _sum: { debit: true, credit: true },
  });

  const openingDebit = previous._sum.debit ?? new Decimal(0);
  const openingCredit = previous._sum.credit ?? new Decimal(0);

  let balance = account.normalBalance === "DEBIT"
    ? openingDebit.minus(openingCredit)
    : openingCredit.minus(openingDebit);

  const movements = lines.map((line) => {
    if (account?.normalBalance === "DEBIT") {
      balance = balance.plus(line.debit).minus(line.credit);
    } else {
      balance = balance.plus(line.credit).minus(line.debit);
    }
    return {
      entryId: line.entry.id,
      entryNumber: line.entry.number,
      date: line.entry.date,
      description: line.entry.description,
      lineDescription: line.description,
      debit: line.debit,
      credit: line.credit,
      balance,
    };
  });

  if (!openingDebit.equals(openingCredit)) {
    movements.unshift({
      entryId: "",
      entryNumber: "SALDO INICIAL",
      date: filter.dateFrom,
      description: "Saldo anterior al período",
      lineDescription: null,
      debit: new Decimal(0),
      credit: new Decimal(0),
      balance: account.normalBalance === "DEBIT"
        ? openingDebit.minus(openingCredit)
        : openingCredit.minus(openingDebit),
    });
  }

  return movements;
}

type ReportFilter = {
  dateFrom: Date;
  dateTo: Date;
  planId: string;
};

export type TrialBalanceRow = {
  accountId: string;
  code: string;
  name: string;
  rootType: string;
  level: number;
  isGroup: boolean;
  debitTotal: Decimal;
  creditTotal: Decimal;
  debitBalance: Decimal;
  creditBalance: Decimal;
};

export async function getTrialBalance(
  tenantId: string,
  filter: ReportFilter,
): Promise<TrialBalanceRow[]> {
  const prisma = getPrismaClient();

  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filter.planId },
    orderBy: { code: "asc" },
  });

  const lines = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { gte: filter.dateFrom, lte: filter.dateTo },
      },
    },
    select: { accountId: true, debit: true, credit: true },
  });

  const accountTotals = new Map<string, { debit: Decimal; credit: Decimal }>();
  for (const line of lines) {
    const current = accountTotals.get(line.accountId) ?? {
      debit: new Decimal(0),
      credit: new Decimal(0),
    };
    current.debit = current.debit.plus(line.debit);
    current.credit = current.credit.plus(line.credit);
    accountTotals.set(line.accountId, current);
  }

  const previousLines = await prisma.accountingJournalLine.groupBy({
    by: ["accountId"],
    where: {
      tenantId,
      accountId: { in: accounts.map(account => account.id) },
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { lt: filter.dateFrom },
      },
    },
    _sum: { debit: true, credit: true },
  });

  const openingBalances = new Map(previousLines.map(line => [
    line.accountId,
    (line._sum.debit ?? new Decimal(0))
      .minus(line._sum.credit ?? new Decimal(0)),
  ]));

  return accounts.map((account) => {
    const totals = accountTotals.get(account.id) ?? {
      debit: new Decimal(0),
      credit: new Decimal(0),
    };

    const net = (openingBalances.get(account.id) ?? new Decimal(0))
      .plus(totals.debit).minus(totals.credit);
    const debitBalance = net.greaterThan(0) ? net : new Decimal(0);
    const creditBalance = net.lessThan(0) ? net.abs() : new Decimal(0);

    return {
      accountId: account.id,
      code: account.code,
      name: account.name,
      rootType: account.rootType,
      level: account.level,
      isGroup: account.isGroup,
      debitTotal: totals.debit,
      creditTotal: totals.credit,
      debitBalance,
      creditBalance,
    };
  }).filter(row =>
    !row.debitTotal.isZero() ||
    !row.creditTotal.isZero() ||
    !row.debitBalance.isZero() ||
    !row.creditBalance.isZero()
  );
}

export type FinancialStatementRow = {
  accountId: string;
  code: string;
  name: string;
  level: number;
  isGroup: boolean;
  balance: Decimal;
};

export async function getIncomeStatement(
  tenantId: string,
  filter: ReportFilter,
): Promise<{ rows: FinancialStatementRow[]; netIncome: Decimal }> {
  const prisma = getPrismaClient();

  const accounts = await prisma.accountingAccount.findMany({
    where: {
      tenantId,
      planId: filter.planId,
      rootType: { in: ["INCOME", "COST_EXPENSE"] },
    },
    orderBy: { code: "asc" },
  });

  const lines = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      accountId: { in: accounts.map((a) => a.id) },
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        sourceType: { not: "CLOSING" },
        NOT: { reversalOf: { is: { sourceType: "CLOSING" } } },
        date: { gte: filter.dateFrom, lte: filter.dateTo },
      },
    },
    select: { accountId: true, debit: true, credit: true },
  });

  const accountTotals = new Map<string, Decimal>();
  for (const line of lines) {
    const account = accounts.find((a) => a.id === line.accountId);
    if (!account) continue;
    const current = accountTotals.get(line.accountId) ?? new Decimal(0);
    if (account.rootType === "INCOME") {
      accountTotals.set(line.accountId, current.plus(line.credit).minus(line.debit));
    } else {
      accountTotals.set(line.accountId, current.plus(line.debit).minus(line.credit));
    }
  }

  let netIncome = new Decimal(0);
  const rows: FinancialStatementRow[] = [];
  for (const account of accounts) {
    const balance = accountTotals.get(account.id) ?? new Decimal(0);
    if (balance.isZero()) continue;
    rows.push({
      accountId: account.id,
      code: account.code,
      name: account.name,
      level: account.level,
      isGroup: account.isGroup,
      balance,
    });
    if (account.rootType === "INCOME") {
      netIncome = netIncome.plus(balance);
    } else {
      netIncome = netIncome.minus(balance);
    }
  }

  return { rows, netIncome };
}

async function getUnclosedResult(
  tenantId: string,
  planId: string,
  dateTo: Date,
): Promise<Decimal> {
  const prisma = getPrismaClient();

  const totals = await prisma.accountingJournalLine.aggregate({
    where: {
      tenantId,
      account: {
        tenantId,
        planId,
        rootType: { in: ["INCOME", "COST_EXPENSE"] },
      },
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { lte: dateTo },
      },
    },
    _sum: { debit: true, credit: true },
  });

  return (totals._sum.credit ?? new Decimal(0))
    .minus(totals._sum.debit ?? new Decimal(0));
}

export async function getBalanceSheet(
  tenantId: string,
  filter: ReportFilter,
): Promise<{
  rows: FinancialStatementRow[];
  totalAssets: Decimal;
  totalLiabilities: Decimal;
  totalEquity: Decimal;
}> {
  const prisma = getPrismaClient();

  const accounts = await prisma.accountingAccount.findMany({
    where: {
      tenantId,
      planId: filter.planId,
      rootType: { in: ["ASSET", "LIABILITY", "EQUITY"] },
    },
    orderBy: { code: "asc" },
  });

  const lines = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      accountId: { in: accounts.map((a) => a.id) },
      entry: {
        tenantId,
        status: { in: ["POSTED", "REVERSED"] },
        date: { lte: filter.dateTo },
      },
    },
    select: { accountId: true, debit: true, credit: true },
  });

  const accountTotals = new Map<string, Decimal>();
  for (const line of lines) {
    const account = accounts.find((a) => a.id === line.accountId);
    if (!account) continue;
    const current = accountTotals.get(line.accountId) ?? new Decimal(0);
    if (account.rootType === "ASSET") {
      accountTotals.set(line.accountId, current.plus(line.debit).minus(line.credit));
    } else {
      accountTotals.set(line.accountId, current.plus(line.credit).minus(line.debit));
    }
  }

  let totalAssets = new Decimal(0);
  let totalLiabilities = new Decimal(0);
  let totalEquity = new Decimal(0);
  const rows: FinancialStatementRow[] = [];

  for (const account of accounts) {
    const balance = accountTotals.get(account.id) ?? new Decimal(0);
    if (balance.isZero()) continue;
    rows.push({
      accountId: account.id,
      code: account.code,
      name: account.name,
      level: account.level,
      isGroup: account.isGroup,
      balance,
    });
    if (account.rootType === "ASSET") totalAssets = totalAssets.plus(balance);
    else if (account.rootType === "LIABILITY") totalLiabilities = totalLiabilities.plus(balance);
    else totalEquity = totalEquity.plus(balance);
  }

  const unclosedResult = await getUnclosedResult(
    tenantId, filter.planId, filter.dateTo
  );

  if (!unclosedResult.isZero()) {
    rows.push({
      accountId: "unclosed-result",
      code: "RESULTADO",
      name: "Resultado acumulado pendiente de cierre",
      level: 1,
      isGroup: false,
      balance: unclosedResult,
    });

    totalEquity = totalEquity.plus(unclosedResult);
  }

  return { rows, totalAssets, totalLiabilities, totalEquity };
}

export type CashFlowItem = { code: string; name: string; amount: Decimal };
export type CashFlowSection = { items: CashFlowItem[]; total: Decimal };
export type CashFlowResult = {
  operatingActivities: CashFlowSection;
  investingActivities: CashFlowSection;
  financingActivities: CashFlowSection;
  netChange: Decimal;
  openingCash: Decimal;
  closingCash: Decimal;
};

async function balancesAtDate(prisma: ReturnType<typeof getPrismaClient>, tenantId: string, planId: string, dateTo: Date, rootTypes?: string[]) {
  const where: Record<string, unknown> = { tenantId, planId };
  if (rootTypes) where.rootType = { in: rootTypes };
  const accounts = await prisma.accountingAccount.findMany({ where, orderBy: { code: "asc" } });
  const lines = await prisma.accountingJournalLine.findMany({
    where: { tenantId, accountId: { in: accounts.map((a) => a.id) }, entry: {
      tenantId,
      status: { in: ["POSTED", "REVERSED"] },
      sourceType: { not: "CLOSING" },
      NOT: { reversalOf: { is: { sourceType: "CLOSING" } } },
      date: { lte: dateTo },
    } },
    select: { accountId: true, debit: true, credit: true },
  });
  const map = new Map<string, Decimal>();
  for (const l of lines) {
    const acc = accounts.find((a) => a.id === l.accountId);
    if (!acc) continue;
    const cur = map.get(l.accountId) ?? new Decimal(0);
    map.set(l.accountId, acc.rootType === "ASSET" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
  }
  return { accounts, map };
}

export async function getCashFlowStatement(
  tenantId: string,
  filter: ReportFilter,
): Promise<CashFlowResult> {
  const prisma = getPrismaClient();
  const dayBefore = new Date(filter.dateFrom.getTime() - 1);

  const { rows: incomeRows, netIncome } = await getIncomeStatement(tenantId, filter);
  void incomeRows;

  const prevBs = await balancesAtDate(prisma, tenantId, filter.planId, dayBefore, ["ASSET", "LIABILITY", "EQUITY"]);
  const currBs = await balancesAtDate(prisma, tenantId, filter.planId, filter.dateTo, ["ASSET", "LIABILITY", "EQUITY"]);


  const openingEntries = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      account: {
        tenantId,
        planId: filter.planId,
        rootType: { in: ["ASSET", "LIABILITY", "EQUITY"] },
      },
      entry: {
        tenantId,
        sourceType: "OPENING",
        status: { in: ["POSTED", "REVERSED"] },
        date: filter.dateFrom,
      },
    },
    select: {
      accountId: true,
      debit: true,
      credit: true,
      account: { select: { rootType: true } },
    },
  });

  for (const line of openingEntries) {
    const previous = prevBs.map.get(line.accountId) ?? new Decimal(0);

    prevBs.map.set(
      line.accountId,
      line.account.rootType === "ASSET"
        ? previous.plus(line.debit).minus(line.credit)
        : previous.plus(line.credit).minus(line.debit),
    );
  }

  // No presentar como flujo ordinario un rango que cruza
  // una apertura posterior al inicio del período.
  const laterOpening = await prisma.accountingJournalEntry.findFirst({
    where: {
      tenantId,
      sourceType: "OPENING",
      status: { in: ["POSTED", "REVERSED"] },
      date: { gt: filter.dateFrom, lte: filter.dateTo },
    },
    select: { id: true },
  });

  if (laterOpening) {
    throw new Error(
      "El rango contiene una apertura contable posterior a su inicio. " +
      "Selecciona un período que comience en la fecha de apertura."
    );
  }

  const change = (accountId: string) => (currBs.map.get(accountId) ?? new Decimal(0)).minus(prevBs.map.get(accountId) ?? new Decimal(0));

  const operating: CashFlowItem[] = [{ code: "NET", name: "Utilidad (pérdida) neta del período", amount: netIncome }];
  const investing: CashFlowItem[] = [];
  const financing: CashFlowItem[] = [];

  let openingCash = new Decimal(0);
  let closingCash = new Decimal(0);

  const cashAccounts = currBs.accounts.filter(acc =>
    acc.rootType === "ASSET" && (
      acc.code === "1.01.01" ||
      acc.code.startsWith("1.01.01.") ||
      acc.code.startsWith("10101") ||
      acc.superciaCode === "10101"
    )
  );

  if (!cashAccounts.length) {
    throw new Error(
      "No se identificaron cuentas de efectivo en el plan contable."
    );
  }

  for (const acc of currBs.accounts) {
    const delta = change(acc.id);
    const isCash = acc.rootType === "ASSET" && (
      acc.code === "1.01.01" ||
      acc.code.startsWith("1.01.01.") ||
      acc.code.startsWith("10101") ||
      acc.superciaCode === "10101"
    );
    if (isCash) {
      openingCash = openingCash.plus(prevBs.map.get(acc.id) ?? new Decimal(0));
      closingCash = closingCash.plus(currBs.map.get(acc.id) ?? new Decimal(0));
      continue;
    }
    if (delta.isZero()) continue;

    if (acc.rootType === "ASSET" && (
      acc.code === "1.02" ||
      acc.code.startsWith("1.02.") ||
      acc.code.startsWith("102")
    )) {
      investing.push({ code: acc.code, name: acc.name, amount: delta.neg() });
    } else if (acc.rootType === "ASSET") {
      operating.push({ code: acc.code, name: acc.name, amount: delta.neg() });
    } else if (acc.rootType === "LIABILITY" && (acc.code.startsWith("2.02") || acc.code.startsWith("202"))) {
      financing.push({ code: acc.code, name: acc.name, amount: delta });
    } else if (acc.rootType === "LIABILITY") {
      operating.push({ code: acc.code, name: acc.name, amount: delta });
    } else if (acc.rootType === "EQUITY") {
      financing.push({ code: acc.code, name: acc.name, amount: delta });
    }
  }

  const sum = (items: CashFlowItem[]) => items.reduce((s, i) => s.plus(i.amount), new Decimal(0));
  const opTotal = sum(operating);
  const invTotal = sum(investing);
  const finTotal = sum(financing);

  const calculatedChange = opTotal.plus(invTotal).plus(finTotal);
  const actualChange = closingCash.minus(openingCash);
  const difference = actualChange.minus(calculatedChange);

  if (!difference.isZero()) {
    throw new Error(
      "El flujo de efectivo requiere conciliación contable. " +
      `Variación calculada: ${calculatedChange.toFixed(2)}; ` +
      `variación de efectivo: ${actualChange.toFixed(2)}; ` +
      `diferencia: ${difference.toFixed(2)}. ` +
      "Revisa los saldos de apertura, cierres y clasificaciones contables."
    );
  }

  return {
    operatingActivities: { items: operating, total: opTotal },
    investingActivities: { items: investing, total: invTotal },
    financingActivities: { items: financing, total: finTotal },
    netChange: calculatedChange,
    openingCash,
    closingCash,
  };
}

export type EquityChangeRow = {
  accountId: string;
  code: string;
  name: string;
  openingBalance: Decimal;
  movements: Decimal;
  closingBalance: Decimal;
};

export async function getEquityChangesStatement(
  tenantId: string,
  filter: ReportFilter,
): Promise<{ rows: EquityChangeRow[]; totalOpening: Decimal; totalMovements: Decimal; totalClosing: Decimal }> {
  const prisma = getPrismaClient();
  const dayBefore = new Date(filter.dateFrom.getTime() - 1);

  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filter.planId, rootType: "EQUITY" },
    orderBy: { code: "asc" },
  });

  const openingLines = await prisma.accountingJournalLine.findMany({
    where: { tenantId, accountId: { in: accounts.map((a) => a.id) }, entry: { tenantId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: dayBefore } } },
    select: { accountId: true, debit: true, credit: true },
  });

  const periodLines = await prisma.accountingJournalLine.findMany({
    where: { tenantId, accountId: { in: accounts.map((a) => a.id) }, entry: { tenantId, status: { in: ["POSTED", "REVERSED"] }, date: { gte: filter.dateFrom, lte: filter.dateTo } } },
    select: { accountId: true, debit: true, credit: true },
  });

  const openMap = new Map<string, Decimal>();
  for (const l of openingLines) {
    const acc = accounts.find((a) => a.id === l.accountId);
    if (!acc) continue;
    const cur = openMap.get(l.accountId) ?? new Decimal(0);
    openMap.set(l.accountId, acc.rootType === "ASSET" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
  }

  const moveMap = new Map<string, Decimal>();
  for (const l of periodLines) {
    const acc = accounts.find((a) => a.id === l.accountId);
    if (!acc) continue;
    const cur = moveMap.get(l.accountId) ?? new Decimal(0);
    moveMap.set(l.accountId, acc.rootType === "ASSET" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
  }

  let totalOpening = new Decimal(0);
  let totalMovements = new Decimal(0);
  let totalClosing = new Decimal(0);
  const rows: EquityChangeRow[] = [];

  for (const acc of accounts) {
    const opening = openMap.get(acc.id) ?? new Decimal(0);
    const movements = moveMap.get(acc.id) ?? new Decimal(0);
    if (opening.isZero() && movements.isZero()) continue;
    const closing = opening.plus(movements);
    rows.push({ accountId: acc.id, code: acc.code, name: acc.name, openingBalance: opening, movements, closingBalance: closing });
    totalOpening = totalOpening.plus(opening);
    totalMovements = totalMovements.plus(movements);
    totalClosing = totalClosing.plus(closing);
  }

  const openingResult = await getUnclosedResult(
    tenantId, filter.planId, dayBefore
  );

  const closingResult = await getUnclosedResult(
    tenantId, filter.planId, filter.dateTo
  );

  const resultMovement = closingResult.minus(openingResult);

  if (!openingResult.isZero() || !closingResult.isZero()) {
    rows.push({
      accountId: "unclosed-result",
      code: "RESULTADO",
      name: "Resultado acumulado pendiente de cierre",
      openingBalance: openingResult,
      movements: resultMovement,
      closingBalance: closingResult,
    });

    totalOpening = totalOpening.plus(openingResult);
    totalMovements = totalMovements.plus(resultMovement);
    totalClosing = totalClosing.plus(closingResult);
  }

  return { rows, totalOpening, totalMovements, totalClosing };
}
