import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export async function getCostExpenseConcepts(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.accountingCostExpenseConcept.findMany({
    where: { tenantId },
    include: {
      costAccount: { select: { id: true, code: true, name: true } },
      expenseAccount: { select: { id: true, code: true, name: true } },
    },
    orderBy: { code: "asc" },
  });
}

export async function checkDuplicateConceptName(
  tenantId: string,
  name: string,
  excludeId?: string,
) {
  const prisma = getPrismaClient();
  const normalized = normalizeName(name);
  const all = await prisma.accountingCostExpenseConcept.findMany({
    where: { tenantId, ...(excludeId ? { NOT: { id: excludeId } } : {}) },
    select: { id: true, name: true },
  });
  return all.some((c) => normalizeName(c.name) === normalized);
}

async function validateCostExpenseAccounts(tenantId: string, ids: string[]) {
  if (ids.length === 0) return;
  const prisma = getPrismaClient();
  const count = await prisma.accountingAccount.count({
    where: {
      id: { in: ids },
      tenantId,
      active: true,
      allowsPosting: true,
      isGroup: false,
      rootType: "COST_EXPENSE",
      plan: { tenantId, status: "ACTIVE" },
    },
  });
  if (count !== ids.length) {
    throw new Error("Cuenta de costo o gasto inválida: debe ser activa, de movimiento y naturaleza 5.");
  }
}

export async function createCostExpenseConcept(
  tenantId: string,
  data: {
    code: string;
    name: string;
    description?: string;
    costAccountId?: string;
    expenseAccountId?: string;
  },
) {
  const prisma = getPrismaClient();
  const ids = [...new Set(
    [data.costAccountId, data.expenseAccountId]
      .filter((id): id is string => Boolean(id))
  )];
  await validateCostExpenseAccounts(tenantId, ids);

  const isDup = await checkDuplicateConceptName(tenantId, data.name);
  if (isDup) {
    throw new Error("Ya existe un concepto con este nombre.");
  }

  return prisma.accountingCostExpenseConcept.create({
    data: {
      tenantId,
      code: data.code,
      name: data.name.trim(),
      description: data.description ?? null,
      costAccountId: data.costAccountId ?? null,
      expenseAccountId: data.expenseAccountId ?? null,
    },
  });
}

export async function updateCostExpenseConcept(
  tenantId: string,
  id: string,
  data: {
    name?: string;
    description?: string;
    costAccountId?: string | null;
    expenseAccountId?: string | null;
    active?: boolean;
  },
) {
  const prisma = getPrismaClient();
  const ids = [...new Set(
    [data.costAccountId, data.expenseAccountId]
      .filter((id): id is string => Boolean(id))
  )];
  await validateCostExpenseAccounts(tenantId, ids);

  if (data.name !== undefined) {
    const isDup = await checkDuplicateConceptName(tenantId, data.name, id);
    if (isDup) {
      throw new Error("Ya existe un concepto con este nombre.");
    }
  }

  return prisma.accountingCostExpenseConcept.update({
    where: { id, tenantId },
    data: {
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.costAccountId !== undefined && { costAccountId: data.costAccountId }),
      ...(data.expenseAccountId !== undefined && { expenseAccountId: data.expenseAccountId }),
      ...(data.active !== undefined && { active: data.active }),
    },
  });
}
