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

// ─── Hierarchical report helpers ─────────────────────────────────────

type HAcct = { id: string; parentId: string | null; isGroup: boolean };

function aggregateTree(
  accounts: HAcct[],
  leafValues: Map<string, Decimal[]>,
  numCols: number,
): Map<string, Decimal[]> {
  const idSet = new Set(accounts.map(a => a.id));
  const childrenOf = new Map<string | null, string[]>();
  for (const a of accounts) {
    const p = a.parentId && idSet.has(a.parentId) ? a.parentId : null;
    const list = childrenOf.get(p) ?? [];
    list.push(a.id);
    childrenOf.set(p, list);
  }
  const zeros = () => Array.from({ length: numCols }, () => new Decimal(0));
  const out = new Map<string, Decimal[]>();
  function walk(id: string): Decimal[] {
    if (out.has(id)) return out.get(id)!;
    const kids = childrenOf.get(id) ?? [];
    if (kids.length === 0) {
      const v = leafValues.get(id) ?? zeros();
      out.set(id, v);
      return v;
    }
    const t = zeros();
    for (const k of kids) {
      const kv = walk(k);
      for (let i = 0; i < numCols; i++) t[i] = t[i].plus(kv[i]);
    }
    out.set(id, t);
    return t;
  }
  for (const r of childrenOf.get(null) ?? []) walk(r);
  for (const a of accounts) if (!out.has(a.id)) out.set(a.id, leafValues.get(a.id) ?? zeros());
  return out;
}

function keepNonZero(accounts: HAcct[], vals: Map<string, Decimal[]>): Set<string> {
  const idSet = new Set(accounts.map(a => a.id));
  const byId = new Map(accounts.map(a => [a.id, a]));
  const keep = new Set<string>();
  for (const a of accounts) {
    const v = vals.get(a.id);
    if (v && v.some(d => !d.isZero())) {
      keep.add(a.id);
      let p = a.parentId;
      while (p && idSet.has(p)) { keep.add(p); p = byId.get(p)!.parentId; }
    }
  }
  return keep;
}

// ─── Enhanced report types ──────────────────────────────────────────

export type EnhancedReportFilters = {
  planId: string;
  dateFrom: Date;
  dateTo: Date;
  sourceType?: string;
  projectId?: string;
  costCenterId?: string;
};

// ─── General Ledger Summary ─────────────────────────────────────────

export type LedgerSummaryRow = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean;
  saldoAnterior: Decimal; debit: Decimal; credit: Decimal; saldo: Decimal;
};

export async function getGeneralLedgerSummary(
  tenantId: string,
  filters: EnhancedReportFilters & { accountId?: string },
): Promise<{ rows: LedgerSummaryRow[]; totals: { saldoAnterior: Decimal; debit: Decimal; credit: Decimal; saldo: Decimal } }> {
  const prisma = getPrismaClient();
  const accWhere: Record<string, unknown> = { tenantId, planId: filters.planId, active: true };
  if (filters.accountId) accWhere.id = filters.accountId;
  const accounts = await prisma.accountingAccount.findMany({ where: accWhere as never, orderBy: { code: "asc" } });

  const leafIds = accounts.filter(a => !a.isGroup).map(a => a.id);
  const z4 = { saldoAnterior: new Decimal(0), debit: new Decimal(0), credit: new Decimal(0), saldo: new Decimal(0) };
  if (leafIds.length === 0) return { rows: [], totals: z4 };

  const lw: Record<string, unknown> = {
    tenantId, accountId: { in: leafIds },
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCenterId ? { costCenterId: filters.costCenterId } : {}),
  };
  const ew: Record<string, unknown> = {
    tenantId, status: { in: ["POSTED", "REVERSED"] },
    ...(filters.sourceType ? { sourceType: filters.sourceType } : {}),
  };

  const [prevLines, periodLines] = await Promise.all([
    prisma.accountingJournalLine.groupBy({
      by: ["accountId"],
      where: { ...lw, entry: { ...ew, date: { lt: filters.dateFrom } } } as never,
      _sum: { debit: true, credit: true },
    }),
    prisma.accountingJournalLine.groupBy({
      by: ["accountId"],
      where: { ...lw, entry: { ...ew, date: { gte: filters.dateFrom, lte: filters.dateTo } } } as never,
      _sum: { debit: true, credit: true },
    }),
  ]);

  const prevMap = new Map(prevLines.map(l => [l.accountId, { d: l._sum.debit ?? new Decimal(0), c: l._sum.credit ?? new Decimal(0) }]));
  const perMap = new Map(periodLines.map(l => [l.accountId, { d: l._sum.debit ?? new Decimal(0), c: l._sum.credit ?? new Decimal(0) }]));
  const accById = new Map(accounts.map(a => [a.id, a]));

  const leafVals = new Map<string, Decimal[]>();
  for (const id of leafIds) {
    const acc = accById.get(id)!;
    const prev = prevMap.get(id);
    const per = perMap.get(id);
    const isD = acc.normalBalance === "DEBIT";
    const sa = isD
      ? (prev?.d ?? new Decimal(0)).minus(prev?.c ?? new Decimal(0))
      : (prev?.c ?? new Decimal(0)).minus(prev?.d ?? new Decimal(0));
    const db = per?.d ?? new Decimal(0);
    const cr = per?.c ?? new Decimal(0);
    const saldo = isD ? sa.plus(db).minus(cr) : sa.plus(cr).minus(db);
    leafVals.set(id, [sa, db, cr, saldo]);
  }

  const agg = aggregateTree(accounts, leafVals, 4);
  const keepSet = keepNonZero(accounts, agg);

  const rows: LedgerSummaryRow[] = [];
  let tsa = new Decimal(0), tdb = new Decimal(0), tcr = new Decimal(0), tsl = new Decimal(0);

  for (const acc of accounts) {
    if (!keepSet.has(acc.id)) continue;
    const v = agg.get(acc.id)!;
    rows.push({
      accountId: acc.id, code: acc.code, name: acc.name, f101Code: acc.f101Code,
      level: acc.level, isGroup: acc.isGroup,
      saldoAnterior: v[0], debit: v[1], credit: v[2], saldo: v[3],
    });
    if (!acc.parentId || !accounts.find(a => a.id === acc.parentId)) {
      tsa = tsa.plus(v[0]); tdb = tdb.plus(v[1]); tcr = tcr.plus(v[2]); tsl = tsl.plus(v[3]);
    }
  }
  return { rows, totals: { saldoAnterior: tsa, debit: tdb, credit: tcr, saldo: tsl } };
}

// ─── General Ledger Detail (paginated) ──────────────────────────────

export type LedgerDetailRow = {
  date: Date; entryNumber: string; sequential: number; description: string;
  sourceType: string; sourceId: string | null;
  debit: Decimal; credit: Decimal; runningBalance: Decimal;
};

export async function getGeneralLedgerDetail(
  tenantId: string,
  filter: {
    accountId: string; dateFrom: Date; dateTo: Date;
    sourceType?: string; projectId?: string; costCenterId?: string;
    search?: string; page: number; pageSize: number;
  },
): Promise<{ rows: LedgerDetailRow[]; total: number; saldoAnterior: Decimal }> {
  const prisma = getPrismaClient();
  const account = await prisma.accountingAccount.findFirst({
    where: { id: filter.accountId, tenantId },
    select: { normalBalance: true },
  });
  if (!account) throw new Error("Cuenta no encontrada.");

  const lw: Record<string, unknown> = {
    tenantId, accountId: filter.accountId,
    ...(filter.projectId ? { projectId: filter.projectId } : {}),
    ...(filter.costCenterId ? { costCenterId: filter.costCenterId } : {}),
  };
  const ew: Record<string, unknown> = {
    tenantId, status: { in: ["POSTED", "REVERSED"] },
    ...(filter.sourceType ? { sourceType: filter.sourceType } : {}),
    ...(filter.search ? { OR: [
      { description: { contains: filter.search, mode: "insensitive" } },
      { number: { contains: filter.search, mode: "insensitive" } },
    ] } : {}),
  };

  const prevAgg = await prisma.accountingJournalLine.aggregate({
    where: { ...lw, entry: { ...ew, date: { lt: filter.dateFrom } } } as never,
    _sum: { debit: true, credit: true },
  });
  const pD = prevAgg._sum.debit ?? new Decimal(0);
  const pC = prevAgg._sum.credit ?? new Decimal(0);
  const saldoAnterior = account.normalBalance === "DEBIT" ? pD.minus(pC) : pC.minus(pD);

  const dateFilter = { gte: filter.dateFrom, lte: filter.dateTo };
  const periodWhere = { ...lw, entry: { ...ew, date: dateFilter } } as never;

  const total = await prisma.accountingJournalLine.count({ where: periodWhere });
  const skip = (filter.page - 1) * filter.pageSize;
  let runBal = saldoAnterior;

  if (skip > 0) {
    const pre = await prisma.accountingJournalLine.findMany({
      where: periodWhere,
      select: { debit: true, credit: true },
      orderBy: [{ entry: { date: "asc" } }, { entry: { number: "asc" } }, { id: "asc" }],
      take: skip,
    });
    for (const l of pre) {
      runBal = account.normalBalance === "DEBIT"
        ? runBal.plus(l.debit).minus(l.credit) : runBal.plus(l.credit).minus(l.debit);
    }
  }

  const lines = await prisma.accountingJournalLine.findMany({
    where: periodWhere,
    include: { entry: { select: { number: true, date: true, description: true, sourceType: true, sourceId: true } } },
    orderBy: [{ entry: { date: "asc" } }, { entry: { number: "asc" } }, { id: "asc" }],
    skip, take: filter.pageSize,
  });

  const rows: LedgerDetailRow[] = lines.map(l => {
    runBal = account.normalBalance === "DEBIT"
      ? runBal.plus(l.debit).minus(l.credit) : runBal.plus(l.credit).minus(l.debit);
    const parts = l.entry.number.split("-");
    return {
      date: l.entry.date, entryNumber: l.entry.number,
      sequential: parseInt(parts[parts.length - 1] ?? "0", 10),
      description: l.entry.description, sourceType: l.entry.sourceType,
      sourceId: l.entry.sourceId, debit: l.debit, credit: l.credit, runningBalance: runBal,
    };
  });
  return { rows, total, saldoAnterior };
}

// ─── Trial Balance Report ───────────────────────────────────────────

export type TrialBalanceReportRow = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean;
  saldoAnterior: Decimal; debit: Decimal; credit: Decimal;
  deudor: Decimal; acreedor: Decimal;
};

export async function getTrialBalanceReport(
  tenantId: string,
  filters: EnhancedReportFilters & { includeZeros?: boolean },
): Promise<{ rows: TrialBalanceReportRow[]; totals: { saldoAnterior: Decimal; debit: Decimal; credit: Decimal; deudor: Decimal; acreedor: Decimal } }> {
  const prisma = getPrismaClient();
  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filters.planId, active: true },
    orderBy: { code: "asc" },
  });

  const leafIds = accounts.filter(a => !a.isGroup).map(a => a.id);
  const z5 = { saldoAnterior: new Decimal(0), debit: new Decimal(0), credit: new Decimal(0), deudor: new Decimal(0), acreedor: new Decimal(0) };
  if (leafIds.length === 0) return { rows: [], totals: z5 };

  const lw: Record<string, unknown> = {
    tenantId, accountId: { in: leafIds },
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCenterId ? { costCenterId: filters.costCenterId } : {}),
  };
  const ew = { tenantId, status: { in: ["POSTED", "REVERSED"] as const } };

  const [prevLines, periodLines] = await Promise.all([
    prisma.accountingJournalLine.groupBy({
      by: ["accountId"],
      where: { ...lw, entry: { ...ew, date: { lt: filters.dateFrom } } } as never,
      _sum: { debit: true, credit: true },
    }),
    prisma.accountingJournalLine.groupBy({
      by: ["accountId"],
      where: { ...lw, entry: { ...ew, date: { gte: filters.dateFrom, lte: filters.dateTo } } } as never,
      _sum: { debit: true, credit: true },
    }),
  ]);

  const prevMap = new Map(prevLines.map(l => [l.accountId, { d: l._sum.debit ?? new Decimal(0), c: l._sum.credit ?? new Decimal(0) }]));
  const perMap = new Map(periodLines.map(l => [l.accountId, { d: l._sum.debit ?? new Decimal(0), c: l._sum.credit ?? new Decimal(0) }]));

  const leafVals = new Map<string, Decimal[]>();
  for (const id of leafIds) {
    const prev = prevMap.get(id);
    const per = perMap.get(id);
    const sa = (prev?.d ?? new Decimal(0)).minus(prev?.c ?? new Decimal(0));
    const db = per?.d ?? new Decimal(0);
    const cr = per?.c ?? new Decimal(0);
    const sf = sa.plus(db).minus(cr);
    leafVals.set(id, [sa, db, cr, sf.greaterThan(0) ? sf : new Decimal(0), sf.lessThan(0) ? sf.abs() : new Decimal(0)]);
  }

  const agg = aggregateTree(accounts, leafVals, 5);
  const keepSet = filters.includeZeros ? new Set(accounts.map(a => a.id)) : keepNonZero(accounts, agg);

  const rows: TrialBalanceReportRow[] = [];
  let tsa = new Decimal(0), tdb = new Decimal(0), tcr = new Decimal(0), tdr = new Decimal(0), tac = new Decimal(0);

  for (const acc of accounts) {
    if (!keepSet.has(acc.id)) continue;
    const v = agg.get(acc.id)!;
    rows.push({
      accountId: acc.id, code: acc.code, name: acc.name, f101Code: acc.f101Code,
      level: acc.level, isGroup: acc.isGroup,
      saldoAnterior: v[0], debit: v[1], credit: v[2], deudor: v[3], acreedor: v[4],
    });
    if (!acc.parentId || !accounts.find(a => a.id === acc.parentId)) {
      tsa = tsa.plus(v[0]); tdb = tdb.plus(v[1]); tcr = tcr.plus(v[2]); tdr = tdr.plus(v[3]); tac = tac.plus(v[4]);
    }
  }
  return { rows, totals: { saldoAnterior: tsa, debit: tdb, credit: tcr, deudor: tdr, acreedor: tac } };
}

// ─── Income Statement Report ────────────────────────────────────────

export type IncomeStatementReportRow = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean; rootType: string; balance: Decimal;
};

export async function getIncomeStatementReport(
  tenantId: string,
  filters: EnhancedReportFilters,
): Promise<{ rows: IncomeStatementReportRow[]; totalIncome: Decimal; totalExpenses: Decimal; netResult: Decimal }> {
  const prisma = getPrismaClient();
  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filters.planId, rootType: { in: ["INCOME", "COST_EXPENSE"] }, active: true },
    orderBy: { code: "asc" },
  });

  const leafIds = accounts.filter(a => !a.isGroup).map(a => a.id);
  if (leafIds.length === 0) return { rows: [], totalIncome: new Decimal(0), totalExpenses: new Decimal(0), netResult: new Decimal(0) };

  const accById = new Map(accounts.map(a => [a.id, a]));
  const lw: Record<string, unknown> = {
    tenantId, accountId: { in: leafIds },
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCenterId ? { costCenterId: filters.costCenterId } : {}),
  };

  const lines = await prisma.accountingJournalLine.groupBy({
    by: ["accountId"],
    where: {
      ...lw,
      entry: {
        tenantId, status: { in: ["POSTED", "REVERSED"] },
        sourceType: { not: "CLOSING" },
        NOT: { reversalOf: { is: { sourceType: "CLOSING" } } },
        date: { gte: filters.dateFrom, lte: filters.dateTo },
      },
    } as never,
    _sum: { debit: true, credit: true },
  });

  const leafVals = new Map<string, Decimal[]>();
  for (const l of lines) {
    const acc = accById.get(l.accountId);
    if (!acc) continue;
    const d = l._sum.debit ?? new Decimal(0);
    const c = l._sum.credit ?? new Decimal(0);
    leafVals.set(l.accountId, [acc.rootType === "INCOME" ? c.minus(d) : d.minus(c)]);
  }

  const agg = aggregateTree(accounts, leafVals, 1);
  const keepSet = keepNonZero(accounts, agg);

  const rows: IncomeStatementReportRow[] = [];
  let totalIncome = new Decimal(0);
  let totalExpenses = new Decimal(0);

  for (const acc of accounts) {
    if (!keepSet.has(acc.id)) continue;
    const v = agg.get(acc.id)!;
    rows.push({
      accountId: acc.id, code: acc.code, name: acc.name, f101Code: acc.f101Code,
      level: acc.level, isGroup: acc.isGroup, rootType: acc.rootType, balance: v[0],
    });
    if (acc.level === 1) {
      if (acc.rootType === "INCOME") totalIncome = totalIncome.plus(v[0]);
      else totalExpenses = totalExpenses.plus(v[0]);
    }
  }
  return { rows, totalIncome, totalExpenses, netResult: totalIncome.minus(totalExpenses) };
}

// ─── Balance Sheet Report ───────────────────────────────────────────

export type BalanceSheetReportRow = {
  accountId: string; code: string; name: string; f101Code: string | null;
  level: number; isGroup: boolean; rootType: string; balance: Decimal;
};

export async function getBalanceSheetReport(
  tenantId: string,
  filters: Omit<EnhancedReportFilters, "dateFrom">,
): Promise<{
  rows: BalanceSheetReportRow[];
  totalAssets: Decimal; totalLiabilities: Decimal; totalEquity: Decimal;
  totalLiabilitiesEquity: Decimal; difference: Decimal;
}> {
  const prisma = getPrismaClient();
  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: filters.planId, rootType: { in: ["ASSET", "LIABILITY", "EQUITY"] }, active: true },
    orderBy: { code: "asc" },
  });

  const leafIds = accounts.filter(a => !a.isGroup).map(a => a.id);
  const accById = new Map(accounts.map(a => [a.id, a]));
  const lw: Record<string, unknown> = {
    tenantId, accountId: { in: leafIds },
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCenterId ? { costCenterId: filters.costCenterId } : {}),
  };

  const lines = await prisma.accountingJournalLine.groupBy({
    by: ["accountId"],
    where: {
      ...lw,
      entry: { tenantId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: filters.dateTo } },
    } as never,
    _sum: { debit: true, credit: true },
  });

  const leafVals = new Map<string, Decimal[]>();
  for (const l of lines) {
    const acc = accById.get(l.accountId);
    if (!acc) continue;
    const d = l._sum.debit ?? new Decimal(0);
    const c = l._sum.credit ?? new Decimal(0);
    leafVals.set(l.accountId, [acc.rootType === "ASSET" ? d.minus(c) : c.minus(d)]);
  }

  const agg = aggregateTree(accounts, leafVals, 1);
  const unclosed = await getUnclosedResult(tenantId, filters.planId, filters.dateTo);
  const keepSet = keepNonZero(accounts, agg);

  const rows: BalanceSheetReportRow[] = [];
  let totalAssets = new Decimal(0);
  let totalLiabilities = new Decimal(0);
  let totalEquity = new Decimal(0);

  for (const acc of accounts) {
    if (!keepSet.has(acc.id)) continue;
    const v = agg.get(acc.id)!;
    rows.push({
      accountId: acc.id, code: acc.code, name: acc.name, f101Code: acc.f101Code,
      level: acc.level, isGroup: acc.isGroup, rootType: acc.rootType, balance: v[0],
    });
    if (acc.level === 1) {
      if (acc.rootType === "ASSET") totalAssets = totalAssets.plus(v[0]);
      else if (acc.rootType === "LIABILITY") totalLiabilities = totalLiabilities.plus(v[0]);
      else totalEquity = totalEquity.plus(v[0]);
    }
  }

  if (!unclosed.isZero()) {
    rows.push({
      accountId: "unclosed-result", code: "RESULTADO", name: "Resultado del ejercicio",
      f101Code: null, level: 1, isGroup: false, rootType: "EQUITY", balance: unclosed,
    });
    totalEquity = totalEquity.plus(unclosed);
  }

  const totalLP = totalLiabilities.plus(totalEquity);
  return { rows, totalAssets, totalLiabilities, totalEquity, totalLiabilitiesEquity: totalLP, difference: totalAssets.minus(totalLP) };
}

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
