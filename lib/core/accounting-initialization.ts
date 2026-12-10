import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingAccountMappingKey } from "@prisma/client";

type SeedAccount = {
  code: string;
  name: string;
  superciaCode: string;
  rootType: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "COST_EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  isGroup: boolean;
  allowsPosting: boolean;
  f101Code: string | null;
  origin: "OFFICIAL" | "AUXILIARY";
};

type InitResult = {
  planId: string;
  created: number;
  skipped: number;
  mappingsConfigured: number;
  total: number;
};

type PreviewItem = {
  code: string;
  name: string;
  action: "create" | "exists";
};

function buildParentCode(code: string): string | null {
  const parts = code.split(".");
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(".");
}

export async function previewInitialization(
  tenantId: string,
  seedAccounts: SeedAccount[],
): Promise<{ items: PreviewItem[]; newCount: number; existingCount: number }> {
  const prisma = getPrismaClient();

  const existingPlan = await prisma.accountingPlan.findFirst({
    where: { tenantId, status: "ACTIVE" },
  });

  const existingCodes = new Set<string>();
  if (existingPlan) {
    const accounts = await prisma.accountingAccount.findMany({
      where: { tenantId, planId: existingPlan.id },
      select: { code: true },
    });
    for (const a of accounts) existingCodes.add(a.code);
  }

  let newCount = 0;
  let existingCount = 0;
  const items: PreviewItem[] = [];

  for (const seed of seedAccounts) {
    if (existingCodes.has(seed.code)) {
      existingCount++;
      items.push({ code: seed.code, name: seed.name, action: "exists" });
    } else {
      newCount++;
      items.push({ code: seed.code, name: seed.name, action: "create" });
    }
  }

  return { items, newCount, existingCount };
}

export async function initializeEcuadorCatalog(
  tenantId: string,
  createdByUserId: string,
  seedAccounts: SeedAccount[],
  defaultMappings: Partial<Record<AccountingAccountMappingKey, string>>,
): Promise<InitResult> {
  const prisma = getPrismaClient();

  let plan = await prisma.accountingPlan.findFirst({
    where: { tenantId, source: "SUPERCIAS_NIIF" },
  });

  if (!plan) {
    const activePlan = await prisma.accountingPlan.findFirst({
      where: { tenantId, status: "ACTIVE" },
    });

    plan = await prisma.accountingPlan.create({
      data: {
        tenantId,
        name: "Plan contable Ecuador — NIIF",
        description:
          "Catálogo basado en el plan de cuentas de la Superintendencia de Compañías del Ecuador, adaptado con cuentas auxiliares operativas.",
        source: "SUPERCIAS_NIIF",
        version: "2024.1",
        status: activePlan ? "DRAFT" : "ACTIVE",
        createdByUserId,
      },
    });

    if (!activePlan) {
      await prisma.accountingPlan.update({
        where: { id: plan.id },
        data: { status: "ACTIVE" },
      });
    }
  }

  const existingAccounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: plan.id },
    select: { id: true, code: true },
  });

  const codeToId = new Map<string, string>();
  for (const a of existingAccounts) codeToId.set(a.code, a.id);

  const sorted = [...seedAccounts].sort((a, b) =>
    a.code.localeCompare(b.code),
  );

  let created = 0;
  let skipped = 0;

  for (const seed of sorted) {
    if (codeToId.has(seed.code)) {
      skipped++;
      continue;
    }

    const parentCode = buildParentCode(seed.code);
    const parentId = parentCode ? (codeToId.get(parentCode) ?? null) : null;

    const account = await prisma.accountingAccount.create({
      data: {
        tenantId,
        planId: plan.id,
        code: seed.code,
        name: seed.name,
        parentId,
        level: seed.code.split(".").length,
        rootType: seed.rootType,
        normalBalance: seed.normalBalance,
        isGroup: seed.isGroup,
        allowsPosting: seed.allowsPosting,
        f101Code: seed.f101Code ?? null,
        superciaCode: seed.superciaCode,
        origin: seed.origin,
      },
    });

    codeToId.set(seed.code, account.id);
    created++;
  }

  let mappingsConfigured = 0;
  const existingMappings = await prisma.accountingAccountMapping.findMany({
    where: { tenantId },
    select: { key: true },
  });
  const existingKeys = new Set(existingMappings.map((m) => m.key));

  for (const [key, code] of Object.entries(defaultMappings)) {
    if (existingKeys.has(key as AccountingAccountMappingKey)) continue;
    const accountId = codeToId.get(code as string);
    if (!accountId) continue;

    await prisma.accountingAccountMapping.create({
      data: {
        tenantId,
        key: key as AccountingAccountMappingKey,
        accountId,
      },
    });
    mappingsConfigured++;
  }

  return { planId: plan.id, created, skipped, mappingsConfigured, total: seedAccounts.length };
}

export async function addMissingAccounts(
  tenantId: string,
  seedAccounts: SeedAccount[],
): Promise<{ added: number; skipped: number }> {
  const prisma = getPrismaClient();

  const plan = await prisma.accountingPlan.findFirst({
    where: { tenantId, source: "SUPERCIAS_NIIF", status: "ACTIVE" },
  });
  if (!plan) throw new Error("No se encontró un plan Ecuador NIIF activo");

  const existingAccounts = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: plan.id },
    select: { id: true, code: true },
  });

  const codeToId = new Map<string, string>();
  for (const a of existingAccounts) codeToId.set(a.code, a.id);

  const sorted = [...seedAccounts].sort((a, b) =>
    a.code.localeCompare(b.code),
  );

  let added = 0;
  let skipped = 0;

  for (const seed of sorted) {
    if (codeToId.has(seed.code)) {
      skipped++;
      continue;
    }

    const parentCode = buildParentCode(seed.code);
    const parentId = parentCode ? (codeToId.get(parentCode) ?? null) : null;

    const account = await prisma.accountingAccount.create({
      data: {
        tenantId,
        planId: plan.id,
        code: seed.code,
        name: seed.name,
        parentId,
        level: seed.code.split(".").length,
        rootType: seed.rootType,
        normalBalance: seed.normalBalance,
        isGroup: seed.isGroup,
        allowsPosting: seed.allowsPosting,
        f101Code: seed.f101Code ?? null,
        superciaCode: seed.superciaCode,
        origin: seed.origin,
      },
    });

    codeToId.set(seed.code, account.id);
    added++;
  }

  return { added, skipped };
}
