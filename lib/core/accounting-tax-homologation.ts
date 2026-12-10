import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import { Decimal } from "@prisma/client/runtime/library";

export type F101CasilleroMapping = {
  casillero: string;
  description: string;
  superciasCodes: string[];
};

export type F101Row = {
  casillero: string;
  description: string;
  accounts: Array<{ id: string; code: string; name: string }>;
  balance: Decimal;
};

export async function getF101Report(
  tenantId: string,
  planId: string,
  dateTo: Date,
  casilleroMappings: F101CasilleroMapping[],
): Promise<F101Row[]> {
  const prisma = getPrismaClient();

  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId, active: true },
    select: { id: true, code: true, name: true, f101Code: true, normalBalance: true, superciaCode: true },
  });

  const lines = await prisma.accountingJournalLine.findMany({
    where: {
      tenantId,
      entry: { tenantId, status: { in: ["POSTED", "REVERSED"] }, date: { lte: dateTo } },
    },
    select: { accountId: true, debit: true, credit: true },
  });

  const balances = new Map<string, Decimal>();
  for (const line of lines) {
    const current = balances.get(line.accountId) ?? new Decimal(0);
    const account = accounts.find((a) => a.id === line.accountId);
    if (!account) continue;
    if (account.normalBalance === "DEBIT") {
      balances.set(line.accountId, current.plus(line.debit).minus(line.credit));
    } else {
      balances.set(line.accountId, current.plus(line.credit).minus(line.debit));
    }
  }

  const superciaToAccount = new Map<string, typeof accounts[number]>();
  for (const a of accounts) {
    if (a.superciaCode) superciaToAccount.set(a.superciaCode, a);
    if (a.f101Code) {
      const existing = superciaToAccount.get(`f101:${a.f101Code}`);
      if (!existing) superciaToAccount.set(`f101:${a.f101Code}`, a);
    }
  }

  const rows: F101Row[] = [];

  for (const mapping of casilleroMappings) {
    const matchedAccounts: typeof accounts = [];
    let totalBalance = new Decimal(0);

    for (const supCode of mapping.superciasCodes) {
      const account = superciaToAccount.get(supCode);
      if (account) {
        matchedAccounts.push(account);
        totalBalance = totalBalance.plus(balances.get(account.id) ?? new Decimal(0));
      }
    }

    const accountsByF101 = accounts.filter((a) => a.f101Code === mapping.casillero);
    for (const a of accountsByF101) {
      if (!matchedAccounts.find((m) => m.id === a.id)) {
        matchedAccounts.push(a);
        totalBalance = totalBalance.plus(balances.get(a.id) ?? new Decimal(0));
      }
    }

    rows.push({
      casillero: mapping.casillero,
      description: mapping.description,
      accounts: matchedAccounts.map((a) => ({ id: a.id, code: a.code, name: a.name })),
      balance: totalBalance,
    });
  }

  return rows;
}

export type HomologationStatus = {
  totalCasilleros: number;
  mappedCasilleros: number;
  unmappedCasilleros: number;
  unmappedKeys: string[];
};

export async function getHomologationStatus(
  tenantId: string,
  planId: string,
  casilleroMappings: F101CasilleroMapping[],
): Promise<HomologationStatus> {
  const prisma = getPrismaClient();

  const accounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId, active: true },
    select: { superciaCode: true, f101Code: true },
  });

  const superciaCodesInPlan = new Set<string>();
  const f101CodesInPlan = new Set<string>();
  for (const a of accounts) {
    if (a.superciaCode) superciaCodesInPlan.add(a.superciaCode);
    if (a.f101Code) f101CodesInPlan.add(a.f101Code);
  }

  let mappedCount = 0;
  const unmapped: string[] = [];

  for (const mapping of casilleroMappings) {
    const hasSuperciaMatch = mapping.superciasCodes.some((c) => superciaCodesInPlan.has(c));
    const hasF101Match = f101CodesInPlan.has(mapping.casillero);

    if (hasSuperciaMatch || hasF101Match) {
      mappedCount++;
    } else {
      unmapped.push(mapping.casillero);
    }
  }

  return {
    totalCasilleros: casilleroMappings.length,
    mappedCasilleros: mappedCount,
    unmappedCasilleros: unmapped.length,
    unmappedKeys: unmapped,
  };
}
