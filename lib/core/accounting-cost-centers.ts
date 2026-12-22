import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingCostCenterType } from "@prisma/client";

export async function getCostCenters(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.accountingCostCenter.findMany({
    where: { tenantId },
    orderBy: { code: "asc" },
  });
}

export async function getCostCenterById(tenantId: string, id: string) {
  const prisma = getPrismaClient();
  return prisma.accountingCostCenter.findFirst({
    where: { id, tenantId },
  });
}

export async function createCostCenter(
  tenantId: string,
  data: {
    code: string;
    name: string;
    description?: string;
    type?: AccountingCostCenterType;
    parentId?: string;
    active?: boolean;
  },
) {
  const prisma = getPrismaClient();
  const type = data.type ?? "COST_CENTER";

  const existing = await prisma.accountingCostCenter.findFirst({
    where: { tenantId, code: data.code, type },
  });
  if (existing) {
    throw new Error(`Ya existe un ${type === "PROJECT" ? "proyecto" : "centro de costo"} con código "${data.code}".`);
  }

  if (data.parentId) {
    const parent = await prisma.accountingCostCenter.findFirst({
      where: { id: data.parentId, tenantId, active: true },
    });
    if (!parent) throw new Error("Centro superior inválido.");
  }

  return prisma.accountingCostCenter.create({
    data: {
      tenantId,
      code: data.code.trim(),
      name: data.name.trim(),
      description: data.description ?? null,
      type,
      parentId: data.parentId ?? null,
      active: data.active !== false,
    },
  });
}

export async function updateCostCenter(
  tenantId: string,
  id: string,
  data: {
    code?: string;
    name?: string;
    description?: string;
    active?: boolean;
  },
) {
  const prisma = getPrismaClient();
  return prisma.accountingCostCenter.update({
    where: { id, tenantId },
    data: {
      ...(data.code !== undefined && { code: data.code.trim() }),
      ...(data.name !== undefined && { name: data.name.trim() }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.active !== undefined && { active: data.active }),
    },
  });
}
