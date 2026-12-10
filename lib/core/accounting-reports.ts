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
    orderBy: { entry: { date: "asc" } },
  });

  const account = await prisma.accountingAccount.findFirst({
    where: { id: filter.accountId, tenantId },
    select: { normalBalance: true },
  });

  let balance = new Decimal(0);
  return lines.map((line) => {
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
    where: { tenantId, planId: filter.planId, active: true },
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

  return accounts.map((account) => {
    const totals = accountTotals.get(account.id) ?? {
      debit: new Decimal(0),
      credit: new Decimal(0),
    };

    const net = totals.debit.minus(totals.credit);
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
  }).filter((row) => !row.debitTotal.isZero() || !row.creditTotal.isZero());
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
      active: true,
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
    if (account.normalBalance === "CREDIT") {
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
      active: true,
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
    if (account.normalBalance === "DEBIT") {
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
  const where: Record<string, unknown> = { tenantId, planId, active: true, allowsPosting: true };
  if (rootTypes) where.rootType = { in: rootTypes };
  const accounts = await prisma.accountingAccount.findMany({ where, orderBy: { code: "asc" } });
  const lines = await prisma.accountingJournalLine.findMany({
    where: { tenantId, accountId: { in: accounts.map((a) => a.id) }, entry: { tenantId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: dateTo } } },
    select: { accountId: true, debit: true, credit: true },
  });
  const map = new Map<string, Decimal>();
  for (const l of lines) {
    const acc = accounts.find((a) => a.id === l.accountId);
    if (!acc) continue;
    const cur = map.get(l.accountId) ?? new Decimal(0);
    map.set(l.accountId, acc.normalBalance === "DEBIT" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
  }
  return { accounts, map };
}

export async function getCashFlowStatement(
  tenantId: string,
  filter: ReportFilter,
): Promise<CashFlowResult> {
  const prisma = getPrismaClient();
  const dayBefore = new Date(filter.dateFrom);
  dayBefore.setDate(dayBefore.getDate() - 1);

  const { rows: incomeRows, netIncome } = await getIncomeStatement(tenantId, filter);
  void incomeRows;

  const prevBs = await balancesAtDate(prisma, tenantId, filter.planId, dayBefore, ["ASSET", "LIABILITY", "EQUITY"]);
  const currBs = await balancesAtDate(prisma, tenantId, filter.planId, filter.dateTo, ["ASSET", "LIABILITY", "EQUITY"]);

  const change = (accountId: string) => (currBs.map.get(accountId) ?? new Decimal(0)).minus(prevBs.map.get(accountId) ?? new Decimal(0));

  const operating: CashFlowItem[] = [{ code: "NET", name: "Utilidad (pérdida) neta del período", amount: netIncome }];
  const investing: CashFlowItem[] = [];
  const financing: CashFlowItem[] = [];

  let openingCash = new Decimal(0);
  let closingCash = new Decimal(0);

  for (const acc of currBs.accounts) {
    const delta = change(acc.id);
    const isCash = acc.code.startsWith("1.01.01") || acc.code.startsWith("10101") || acc.superciaCode === "10101";
    if (isCash) {
      openingCash = openingCash.plus(prevBs.map.get(acc.id) ?? new Decimal(0));
      closingCash = closingCash.plus(currBs.map.get(acc.id) ?? new Decimal(0));
      continue;
    }
    if (delta.isZero()) continue;

    if (acc.rootType === "ASSET" && acc.code.startsWith("1.02") || acc.code.startsWith("102")) {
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

  return {
    operatingActivities: { items: operating, total: opTotal },
    investingActivities: { items: investing, total: invTotal },
    financingActivities: { items: financing, total: finTotal },
    netChange: opTotal.plus(invTotal).plus(finTotal),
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
  const dayBefore = new Date(filter.dateFrom);
  dayBefore.setDate(dayBefore.getDate() - 1);

  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filter.planId, active: true, rootType: "EQUITY" },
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
    openMap.set(l.accountId, acc.normalBalance === "DEBIT" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
  }

  const moveMap = new Map<string, Decimal>();
  for (const l of periodLines) {
    const acc = accounts.find((a) => a.id === l.accountId);
    if (!acc) continue;
    const cur = moveMap.get(l.accountId) ?? new Decimal(0);
    moveMap.set(l.accountId, acc.normalBalance === "DEBIT" ? cur.plus(l.debit).minus(l.credit) : cur.plus(l.credit).minus(l.debit));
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

  return { rows, totalOpening, totalMovements, totalClosing };
}
