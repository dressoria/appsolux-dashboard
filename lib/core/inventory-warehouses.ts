import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";

export async function getWarehouses(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.inventoryWarehouse.findMany({
    where: { tenantId },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
}

export async function getWarehouseById(tenantId: string, id: string) {
  const prisma = getPrismaClient();
  return prisma.inventoryWarehouse.findFirst({ where: { id, tenantId } });
}

export async function getDefaultWarehouse(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.inventoryWarehouse.findFirst({
    where: { tenantId, isDefault: true, active: true },
  });
}

export async function ensureDefaultWarehouse(tenantId: string) {
  const existing = await getDefaultWarehouse(tenantId);
  if (existing) return existing;
  const prisma = getPrismaClient();
  return prisma.inventoryWarehouse.create({
    data: {
      tenantId,
      code: "PRINCIPAL",
      name: "Bodega Principal",
      isDefault: true,
    },
  });
}

export async function createWarehouse(
  tenantId: string,
  data: {
    code: string;
    name: string;
    address?: string;
    city?: string;
    phone?: string;
    isDefault?: boolean;
  },
) {
  if (typeof data.code !== "string" || !data.code.trim() || typeof data.name !== "string" || !data.name.trim() || data.isDefault !== undefined && typeof data.isDefault !== "boolean") throw new Error("Datos de bodega inválidos.");
  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('warehouse-configuration'))::text`;
    if (data.isDefault) await tx.inventoryWarehouse.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });
    return tx.inventoryWarehouse.create({ data: { tenantId, code: data.code.trim(), name: data.name.trim(), address: data.address, city: data.city, phone: data.phone, isDefault: data.isDefault } });
  });
}

export async function updateWarehouse(
  tenantId: string,
  id: string,
  data: {
    name?: string;
    address?: string;
    city?: string;
    phone?: string;
    active?: boolean;
    isDefault?: boolean;
  },
) {
  if (data.name !== undefined && (typeof data.name !== "string" || !data.name.trim()) || data.isDefault !== undefined && typeof data.isDefault !== "boolean" || data.active !== undefined && typeof data.active !== "boolean") throw new Error("Datos de bodega inválidos.");
  return getPrismaClient().$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${tenantId}), hashtext('warehouse-configuration'))::text`;
    if (!await tx.inventoryWarehouse.findFirst({ where: { id, tenantId } })) throw new Error("Bodega no encontrada en esta empresa.");
    if (data.isDefault) await tx.inventoryWarehouse.updateMany({ where: { tenantId, isDefault: true }, data: { isDefault: false } });
    return tx.inventoryWarehouse.update({ where: { id, tenantId }, data: Object.fromEntries(['name', 'address', 'city', 'phone', 'active', 'isDefault'].filter(key => key in data).map(key => [key, data[key as keyof typeof data]])) });
  });
}

export async function canDeleteWarehouse(tenantId: string, id: string) {
  const prisma = getPrismaClient();
  const count = await prisma.inventoryMovement.count({
    where: { tenantId, warehouseId: id },
  });
  return count === 0;
}
