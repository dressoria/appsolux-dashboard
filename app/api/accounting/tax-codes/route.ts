import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCurrentTenant } from "@/lib/tenant/current-tenant";
import { hasPermission } from "@/lib/auth/permissions";
import { gateModuleApiAccess } from "@/lib/core/capabilities";
import {
  requireTenantOperationalAccess,
  getOperationalAccessErrorResponse,
} from "@/lib/core/tenant-operational-access";
import { getPrismaClient } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";

async function auth(write = false) {
  const user = await getCurrentUser();
  if (!user) return { error: "Sesión requerida.", status: 401 } as const;
  if (user.supportSession || !hasPermission(user, write ? "erp:manage" : "erp:read")) {
    return { error: "Permiso contable requerido.", status: 403 } as const;
  }
  const tenant = await getCurrentTenant(user);
  const gate = await gateModuleApiAccess(tenant.id, "accounting");
  if (gate) return { error: gate.body, status: gate.status } as const;
  return { tenant } as const;
}

export async function GET(req: NextRequest) {
  const result = await auth();
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  const { tenant } = result;
  const prisma = getPrismaClient();

  const url = req.nextUrl;
  const taxType = url.searchParams.get("taxType");
  const search = url.searchParams.get("search")?.trim();
  const status = url.searchParams.get("status");

  const where: Prisma.TaxWithholdingCodeWhereInput = {
    OR: [{ tenantId: null }, { tenantId: tenant.id }],
  };

  if (taxType === "RENTA" || taxType === "IVA") {
    where.taxType = taxType;
  }

  if (status === "active") where.isActive = true;
  else if (status === "inactive") where.isActive = false;

  if (search) {
    where.AND = [
      {
        OR: [
          { code: { contains: search, mode: "insensitive" } },
          { description: { contains: search, mode: "insensitive" } },
        ],
      },
    ];
  }

  const codes = await prisma.taxWithholdingCode.findMany({
    where,
    orderBy: [{ taxType: "asc" }, { code: "asc" }],
    include: {
      accountMappings: {
        where: { tenantId: tenant.id },
        include: {
          assetAccount: { select: { id: true, code: true, name: true } },
          liabilityAccount: { select: { id: true, code: true, name: true } },
          expenseAccount: { select: { id: true, code: true, name: true } },
        },
        take: 1,
      },
    },
  });

  return NextResponse.json(codes);
}

export async function POST(req: NextRequest) {
  const result = await auth(true);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  const { tenant } = result;

  try {
    await requireTenantOperationalAccess(tenant.id);
  } catch (error) {
    const response = getOperationalAccessErrorResponse(error);
    if (response) return NextResponse.json(response.body, { status: response.status });
    throw error;
  }

  const body = await req.json();
  const { taxType, code, description, percentage, isActive, validFrom, validTo, assetAccountId, liabilityAccountId, expenseAccountId } = body;

  if (!taxType || !code?.trim() || !description?.trim() || percentage == null) {
    return NextResponse.json({ error: "Tipo, código, descripción y porcentaje son obligatorios." }, { status: 400 });
  }

  if (taxType !== "RENTA" && taxType !== "IVA") {
    return NextResponse.json({ error: "taxType debe ser RENTA o IVA." }, { status: 400 });
  }

  const pct = Number(percentage);
  if (isNaN(pct) || pct < 0 || pct > 100) {
    return NextResponse.json({ error: "El porcentaje debe estar entre 0 y 100." }, { status: 400 });
  }

  const parsedValidFrom = validFrom ? new Date(validFrom) : new Date();
  const parsedValidTo = validTo ? new Date(validTo) : null;

  if (parsedValidTo && parsedValidTo <= parsedValidFrom) {
    return NextResponse.json({ error: "La fecha de fin debe ser posterior a la de inicio." }, { status: 400 });
  }

  const prisma = getPrismaClient();

  const existing = await prisma.taxWithholdingCode.findFirst({
    where: {
      taxType,
      code: code.trim(),
      OR: [{ tenantId: null }, { tenantId: tenant.id }],
    },
  });

  if (existing) {
    return NextResponse.json({ error: `Ya existe un código ${code.trim()} de tipo ${taxType}.` }, { status: 409 });
  }

  const created = await prisma.taxWithholdingCode.create({
    data: {
      tenantId: tenant.id,
      taxType,
      code: code.trim(),
      description: description.trim(),
      percentage: new Prisma.Decimal(pct),
      isActive: isActive !== false,
      validFrom: parsedValidFrom,
      validTo: parsedValidTo,
      origin: "CUSTOM",
    },
  });

  if (assetAccountId || liabilityAccountId || expenseAccountId) {
    await prisma.taxWithholdingAccountMapping.create({
      data: {
        tenantId: tenant.id,
        withholdingCodeId: created.id,
        assetAccountId: assetAccountId || null,
        liabilityAccountId: liabilityAccountId || null,
        expenseAccountId: expenseAccountId || null,
      },
    });
  }

  return NextResponse.json(created, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const result = await auth(true);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  const { tenant } = result;

  try {
    await requireTenantOperationalAccess(tenant.id);
  } catch (error) {
    const response = getOperationalAccessErrorResponse(error);
    if (response) return NextResponse.json(response.body, { status: response.status });
    throw error;
  }

  const body = await req.json();
  const { id, action, description, percentage, isActive, validFrom, validTo, assetAccountId, liabilityAccountId, expenseAccountId } = body;

  if (!id) {
    return NextResponse.json({ error: "ID requerido." }, { status: 400 });
  }

  const prisma = getPrismaClient();

  const code = await prisma.taxWithholdingCode.findUnique({ where: { id } });
  if (!code) {
    return NextResponse.json({ error: "Código no encontrado." }, { status: 404 });
  }

  if (code.tenantId && code.tenantId !== tenant.id) {
    return NextResponse.json({ error: "No tienes acceso a este código." }, { status: 403 });
  }

  if (action === "toggle") {
    const updated = await prisma.taxWithholdingCode.update({
      where: { id },
      data: { isActive: !code.isActive },
    });
    return NextResponse.json(updated);
  }

  const updateData: Prisma.TaxWithholdingCodeUpdateInput = {};

  if (code.tenantId === tenant.id) {
    if (description !== undefined) updateData.description = description.trim();
    if (percentage !== undefined) {
      const pct = Number(percentage);
      if (isNaN(pct) || pct < 0 || pct > 100) {
        return NextResponse.json({ error: "El porcentaje debe estar entre 0 y 100." }, { status: 400 });
      }
      updateData.percentage = new Prisma.Decimal(pct);
    }
    if (validFrom !== undefined) updateData.validFrom = new Date(validFrom);
    if (validTo !== undefined) updateData.validTo = validTo ? new Date(validTo) : null;
  }

  if (isActive !== undefined) updateData.isActive = isActive;

  if (Object.keys(updateData).length > 0) {
    await prisma.taxWithholdingCode.update({ where: { id }, data: updateData });
  }

  if (assetAccountId !== undefined || liabilityAccountId !== undefined || expenseAccountId !== undefined) {
    await prisma.taxWithholdingAccountMapping.upsert({
      where: { tenantId_withholdingCodeId: { tenantId: tenant.id, withholdingCodeId: id } },
      create: {
        tenantId: tenant.id,
        withholdingCodeId: id,
        assetAccountId: assetAccountId || null,
        liabilityAccountId: liabilityAccountId || null,
        expenseAccountId: expenseAccountId || null,
      },
      update: {
        assetAccountId: assetAccountId || null,
        liabilityAccountId: liabilityAccountId || null,
        expenseAccountId: expenseAccountId || null,
      },
    });
  }

  const updated = await prisma.taxWithholdingCode.findUnique({
    where: { id },
    include: {
      accountMappings: {
        where: { tenantId: tenant.id },
        include: {
          assetAccount: { select: { id: true, code: true, name: true } },
          liabilityAccount: { select: { id: true, code: true, name: true } },
          expenseAccount: { select: { id: true, code: true, name: true } },
        },
        take: 1,
      },
    },
  });

  return NextResponse.json(updated);
}
