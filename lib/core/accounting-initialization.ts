import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingAccountMappingKey } from "@prisma/client";

type SeedAccount = {
  code: string;
  name: string;
  superciaCode?: string;
  rootType: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "COST_EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  isGroup: boolean;
  allowsPosting: boolean;
  f101Code?: string | null;
  origin?: "OFFICIAL" | "AUXILIARY";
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
): Promise<{
  items: PreviewItem[];
  newCount: number;
  existingCount: number;
  f101Found: number;
  f101Missing: number;
  customCount: number;
  totalActive: number;
}> {
  const prisma = getPrismaClient();

  const existingPlan = await prisma.accountingPlan.findFirst({
    where: { tenantId, status: "ACTIVE" },
  });

  const existingCodes = new Set<string>();
  let totalActive = 0;
  if (existingPlan) {
    const accounts = await prisma.accountingAccount.findMany({
      where: { tenantId, planId: existingPlan.id },
      select: { code: true },
    });
    for (const a of accounts) existingCodes.add(a.code);
    totalActive = accounts.length;
  }

  const seedCodes = new Set(seedAccounts.map((s) => s.code));
  let f101Found = 0;
  let f101Missing = 0;
  const items: PreviewItem[] = [];

  for (const seed of seedAccounts) {
    if (existingCodes.has(seed.code)) {
      f101Found++;
      items.push({ code: seed.code, name: seed.name, action: "exists" });
    } else {
      f101Missing++;
      items.push({ code: seed.code, name: seed.name, action: "create" });
    }
  }

  let customCount = 0;
  for (const code of existingCodes) {
    if (!seedCodes.has(code)) customCount++;
  }

  return {
    items,
    newCount: f101Missing,
    existingCount: f101Found,
    f101Found,
    f101Missing,
    customCount,
    totalActive: totalActive + f101Missing,
  };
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
        superciaCode: seed.superciaCode ?? "",
        origin: seed.origin ?? "OFFICIAL",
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

const SEED_COST_EXPENSE_CONCEPTS: Array<{ code: string; name: string }> = [
  { code: "001", name: "Costo de ventas" },
  { code: "002", name: "Costos de producción" },
  { code: "003", name: "Costos de prestación de servicios" },
  { code: "004", name: "Gastos administrativos" },
  { code: "005", name: "Gastos de ventas" },
  { code: "006", name: "Sueldos y salarios" },
  { code: "007", name: "Beneficios sociales" },
  { code: "008", name: "Aportes patronales IESS" },
  { code: "009", name: "Honorarios profesionales" },
  { code: "010", name: "Arrendamientos" },
  { code: "011", name: "Publicidad y propaganda" },
  { code: "012", name: "Transporte" },
  { code: "013", name: "Combustibles y lubricantes" },
  { code: "014", name: "Servicios básicos" },
  { code: "015", name: "Internet y telecomunicaciones" },
  { code: "016", name: "Mantenimiento y reparaciones" },
  { code: "017", name: "Seguros y reaseguros" },
  { code: "018", name: "Suministros y materiales" },
  { code: "019", name: "Comisiones bancarias" },
  { code: "020", name: "Intereses financieros" },
  { code: "021", name: "Depreciaciones" },
  { code: "022", name: "Amortizaciones" },
  { code: "023", name: "Deterioros" },
  { code: "024", name: "Gastos deducibles" },
  { code: "025", name: "Gastos no deducibles" },
  { code: "026", name: "Impuesto a la renta" },
  { code: "027", name: "Participación de trabajadores" },
  { code: "028", name: "Décimo tercer sueldo" },
  { code: "029", name: "Décimo cuarto sueldo" },
  { code: "030", name: "Fondos de reserva" },
  { code: "031", name: "Vacaciones" },
  { code: "032", name: "Viáticos y movilización" },
  { code: "033", name: "Capacitación y formación" },
  { code: "034", name: "Alimentación del personal" },
  { code: "035", name: "Uniformes y dotación" },
  { code: "036", name: "Gastos legales y notariales" },
  { code: "037", name: "Software y licencias" },
  { code: "038", name: "Papelería y útiles de oficina" },
];

export async function initializeCostExpenseConcepts(tenantId: string): Promise<number> {
  const prisma = getPrismaClient();
  const existing = await prisma.accountingCostExpenseConcept.findMany({
    where: { tenantId },
    select: { code: true },
  });
  const existingCodes = new Set(existing.map((e) => e.code));

  let created = 0;
  for (const seed of SEED_COST_EXPENSE_CONCEPTS) {
    if (existingCodes.has(seed.code)) continue;
    await prisma.accountingCostExpenseConcept.create({
      data: {
        tenantId,
        code: seed.code,
        name: seed.name,
        active: true,
      },
    });
    created++;
  }
  return created;
}

export async function initializeCostCenters(tenantId: string): Promise<number> {
  const prisma = getPrismaClient();
  let created = 0;

  const existingCC = await prisma.accountingCostCenter.findFirst({
    where: { tenantId, code: "1", type: "COST_CENTER" },
  });
  if (!existingCC) {
    await prisma.accountingCostCenter.create({
      data: {
        tenantId,
        code: "1",
        name: "Costo General",
        description: "Costo General",
        type: "COST_CENTER",
        active: true,
      },
    });
    created++;
  }

  const existingProj = await prisma.accountingCostCenter.findFirst({
    where: { tenantId, code: "1", type: "PROJECT" },
  });
  if (!existingProj) {
    await prisma.accountingCostCenter.create({
      data: {
        tenantId,
        code: "1",
        name: "Proyecto General",
        description: "Proyecto General",
        type: "PROJECT",
        active: true,
      },
    });
    created++;
  }

  return created;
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
        superciaCode: seed.superciaCode ?? "",
        origin: seed.origin ?? "OFFICIAL",
      },
    });

    codeToId.set(seed.code, account.id);
    added++;
  }

  return { added, skipped };
}
