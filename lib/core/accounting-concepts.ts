import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";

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

  if (ids.length) {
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
      throw new Error("Cuenta de costo o gasto inválida.");
    }
  }
  return prisma.accountingCostExpenseConcept.create({
    data: {
      tenantId,
      code: data.code,
      name: data.name,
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

  if (ids.length) {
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
      throw new Error("Cuenta de costo o gasto inválida.");
    }
  }
  return prisma.accountingCostExpenseConcept.update({
    where: { id, tenantId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.costAccountId !== undefined && { costAccountId: data.costAccountId }),
      ...(data.expenseAccountId !== undefined && { expenseAccountId: data.expenseAccountId }),
      ...(data.active !== undefined && { active: data.active }),
    },
  });
}
