import { PrismaClient } from "@prisma/client";

const PLAN_F101_TOTAL = 924;

type CatalogAccount = {
  code: string;
  name: string;
  rootType: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "COST_EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  isGroup: boolean;
  allowsPosting: boolean;
};

const prisma = new PrismaClient();

function buildParentCode(code: string): string | null {
  const parts = code.split(".");
  if (parts.length <= 1) return null;
  return parts.slice(0, -1).join(".");
}

async function loadCatalog(): Promise<CatalogAccount[]> {
  const mod = await import("../lib/core/accounting-plan-f101-catalog");
  return mod.PLAN_F101_ACCOUNTS;
}

type TenantDiag = {
  tenantId: string;
  tenantName: string;
  planId: string;
  f101Found: number;
  f101Missing: number;
  missingCodes: string[];
  customCount: number;
  totalCurrent: number;
  totalAfter: number;
  conflicts: string[];
};

async function diagnose(
  tenantId: string,
  catalog: CatalogAccount[],
): Promise<TenantDiag | null> {
  const plan = await prisma.accountingPlan.findFirst({
    where: { tenantId, status: "ACTIVE" },
  });
  if (!plan) return null;

  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { name: true },
  });

  const existing = await prisma.accountingAccount.findMany({
    where: { tenantId, planId: plan.id },
    select: { id: true, code: true, isGroup: true, allowsPosting: true, rootType: true },
  });

  const existingByCode = new Map(existing.map((a) => [a.code, a]));
  const catalogCodes = new Set(catalog.map((c) => c.code));

  let f101Found = 0;
  let f101Missing = 0;
  const missingCodes: string[] = [];
  const conflicts: string[] = [];

  for (const seed of catalog) {
    const ex = existingByCode.get(seed.code);
    if (ex) {
      f101Found++;
      if (ex.rootType !== seed.rootType) {
        const lines = await prisma.accountingJournalLine.count({
          where: { accountId: ex.id },
        });
        if (lines > 0) {
          conflicts.push(
            `${seed.code}: rootType actual=${ex.rootType} catálogo=${seed.rootType} (${lines} movimientos — NO se modifica)`,
          );
        }
      }
    } else {
      f101Missing++;
      missingCodes.push(seed.code);
    }
  }

  let customCount = 0;
  for (const code of existingByCode.keys()) {
    if (!catalogCodes.has(code)) customCount++;
  }

  return {
    tenantId,
    tenantName: tenant?.name ?? "(sin nombre)",
    planId: plan.id,
    f101Found,
    f101Missing,
    missingCodes,
    customCount,
    totalCurrent: existing.length,
    totalAfter: existing.length + f101Missing,
    conflicts,
  };
}

async function apply(diag: TenantDiag, catalog: CatalogAccount[]): Promise<number> {
  if (diag.f101Missing === 0) return 0;

  const missingSet = new Set(diag.missingCodes);
  const toCreate = catalog
    .filter((c) => missingSet.has(c.code))
    .sort((a, b) => a.code.localeCompare(b.code));

  const existing = await prisma.accountingAccount.findMany({
    where: { tenantId: diag.tenantId, planId: diag.planId },
    select: { id: true, code: true },
  });
  const codeToId = new Map(existing.map((a) => [a.code, a.id]));

  let created = 0;

  await prisma.$transaction(async (tx) => {
    for (const seed of toCreate) {
      if (codeToId.has(seed.code)) continue;

      const parentCode = buildParentCode(seed.code);
      const parentId = parentCode ? (codeToId.get(parentCode) ?? null) : null;

      const account = await tx.accountingAccount.create({
        data: {
          tenantId: diag.tenantId,
          planId: diag.planId,
          code: seed.code,
          name: seed.name,
          parentId,
          level: seed.code.split(".").length,
          rootType: seed.rootType,
          normalBalance: seed.normalBalance,
          isGroup: seed.isGroup,
          allowsPosting: seed.allowsPosting,
          f101Code: null,
          superciaCode: "",
          origin: "OFFICIAL",
        },
      });

      codeToId.set(seed.code, account.id);
      created++;
    }

    const allAccounts = await tx.accountingAccount.findMany({
      where: { tenantId: diag.tenantId, planId: diag.planId },
      select: { id: true, code: true, parentId: true },
    });

    const refreshedCodeToId = new Map(allAccounts.map((a) => [a.code, a.id]));
    for (const acc of allAccounts) {
      const expectedParentCode = buildParentCode(acc.code);
      const expectedParentId = expectedParentCode
        ? (refreshedCodeToId.get(expectedParentCode) ?? null)
        : null;
      if (acc.parentId !== expectedParentId) {
        await tx.accountingAccount.update({
          where: { id: acc.id },
          data: { parentId: expectedParentId },
        });
      }
    }
  });

  return created;
}

async function main() {
  const args = process.argv.slice(2);
  const isApply = args.includes("--apply");
  const tenantArg = args.find((a) => a.startsWith("--tenant="));
  const targetTenantId = tenantArg ? tenantArg.split("=")[1] : null;

  console.log("=== Backfill F101 — Plan de cuentas ===");
  console.log(`Modo: ${isApply ? "APLICAR" : "DRY-RUN (solo diagnóstico)"}`);
  if (targetTenantId) console.log(`Tenant específico: ${targetTenantId}`);
  console.log();

  const catalog = await loadCatalog();
  console.log(`Catálogo F101: ${catalog.length} cuentas (esperadas: ${PLAN_F101_TOTAL})`);
  if (catalog.length !== PLAN_F101_TOTAL) {
    console.error(`ERROR: El catálogo tiene ${catalog.length} cuentas, se esperaban ${PLAN_F101_TOTAL}.`);
    process.exit(1);
  }
  console.log();

  const where = targetTenantId ? { id: targetTenantId } : {};
  const tenants = await prisma.tenant.findMany({
    where,
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  if (tenants.length === 0) {
    console.log("No se encontraron tenants.");
    return;
  }

  console.log(`Tenants a procesar: ${tenants.length}\n`);

  let totalMissing = 0;
  let totalCreated = 0;

  for (const t of tenants) {
    const diag = await diagnose(t.id, catalog);
    if (!diag) {
      console.log(`[${t.name}] (${t.id}) — Sin plan activo, omitido.`);
      continue;
    }

    console.log(`[${diag.tenantName}] (${diag.tenantId})`);
    console.log(`  Plan: ${diag.planId}`);
    console.log(`  Catálogo F101: ${diag.f101Found} de ${PLAN_F101_TOTAL}`);
    console.log(`  F101 faltantes: ${diag.f101Missing}`);
    console.log(`  Personalizadas/heredadas: ${diag.customCount}`);
    console.log(`  Total actual: ${diag.totalCurrent}`);
    console.log(`  Total esperado: ${diag.totalAfter}`);

    if (diag.conflicts.length > 0) {
      console.log(`  CONFLICTOS (${diag.conflicts.length}):`);
      for (const c of diag.conflicts) {
        console.log(`    ⚠ ${c}`);
      }
    }

    totalMissing += diag.f101Missing;

    if (isApply && diag.f101Missing > 0) {
      const created = await apply(diag, catalog);
      totalCreated += created;
      console.log(`  → Creadas: ${created} cuentas`);
    }

    console.log();
  }

  console.log("=== Resumen ===");
  console.log(`Total F101 faltantes: ${totalMissing}`);
  if (isApply) {
    console.log(`Total creadas: ${totalCreated}`);
  } else if (totalMissing > 0) {
    console.log("Ejecuta con --apply para crear las cuentas faltantes.");
  }
}

main()
  .catch((err) => {
    console.error("Error fatal:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
