import { reverseSaleInventory } from "@/lib/core/sale-inventory-reversal";
import { prepareTreasuryIntegration, integrateSale, cancelTreasurySource } from "@/lib/core/treasury/integration";
import { createSaleRefundObligation } from "@/lib/core/treasury/sale-refunds";
import { assertNoBlockingSriDocument } from "@/lib/core/sale-cancellation-guards";
import { assertSalePaymentMethod, paymentDate, paymentText, salePaymentMoney, saleRequestFingerprint, saleRequestKey, settledDocumentAmount, validateSalePayments } from "@/lib/core/sale-payment-validation";
import { reverseJournalEntry } from "@/lib/core/accounting-journal";
import "@/lib/security/server-only";
import { lockInventory, consumeOrderReservation, inventoryDemand as buildInventoryDemand } from "./inventory-reservations";
import { postSaleJournal, postCogsJournal } from "@/lib/core/treasury/accounting";

import {
  LightweightCustomerIdentificationType,
  LightweightPaymentMethod,
  LightweightPaymentStatus,
  LightweightProductType,
  LightweightProductUnit,
  LightweightSaleStatus,
  Prisma,
} from "@prisma/client";

import { getPrismaClient } from "@/lib/db/prisma";
import { normalizeCustomerInternalCode } from "@/lib/core/customer-internal-code";
import { getLimit } from "@/lib/core/plans";
import { calculateLine } from "@/lib/core/sale-totals-calculator";
import { isUnlimitedCommercialVolume } from "@/lib/core/billing-access-policy";
import { requireTenantOperationalAccess } from "@/lib/core/tenant-operational-access";
import {
  normalizeCustomerIdentification,
  validateCustomerIdentification,
} from "@/lib/core/customer-fiscal";

export type ProductCatalogInput = {
  tenantId: string;
  name: string;
  type?: LightweightProductType;
  primaryCode: string;
  auxiliaryCode?: string;
  description?: string;
  price: number;
  price2?: number;
  price3?: number;
  cost?: number;
  isActive?: boolean;
  trackInventory?: boolean;
  unit?: LightweightProductUnit;
  categoryId?: string;
  stock?: number;
  minStock?: number;
  barcode?: string;
  expiresAt?: Date;
  taxRate?: number;
  iceEnabled?: boolean;
  iceCode?: string;
  iceRate?: number;
  comboItems?: Array<{ componentProductId: string; quantity: number }>;
};

type UpdateProductInput = Partial<Omit<ProductCatalogInput, "tenantId">> & {
  tenantId: string;
  productId: string;
};

type AdjustStockInput = {
  tenantId: string;
  productId: string;
  quantity: number;
  reason?: string;
};

type CreateCustomerInput = {
  tenantId: string;
  name: string;
  tradeName?: string;
  internalCode?: string;
  phone?: string;
  phoneNumbers?: string[];
  email?: string;
  additionalEmails?: string[];
  address?: string;
  country?: string;
  province?: string;
  city?: string;
  parish?: string;
  sector?: string;
  zone?: string;
  customerType?: string;
  customerOrigin?: string;
  groupName?: string;
  assignedSellerId?: string;
  isRelated?: boolean;
  isForeign?: boolean;
  invoiceThirdParty?: boolean;
  identificationType?: LightweightCustomerIdentificationType | null;
  identification?: string;
  taxpayerStatus?: string;
  taxpayerLegalName?: string;
  taxpayerTradeName?: string;
  taxpayerType?: string;
  economicActivity?: string;
  taxDataSource?: string;
  taxDataQueriedAt?: Date | null;
  notes?: string;
  isActive?: boolean;
  gender?: string;
  relatedCustomerId?: string;
  invoiceThirdPartyCustomerId?: string;
};

type UpdateCustomerInput = Partial<Omit<CreateCustomerInput, "tenantId">> & {
  tenantId: string;
  customerId: string;
};

export type SalePaymentInput = {
  method: LightweightPaymentMethod;
  amount: number;
  treasuryAccountId?: string;
  referenceNumber?: string;
  batchNumber?: string;
  voucherNumber?: string;
  dueDate?: string;
};

export type CreateSaleInput = {
  sourceOrderId?: string;
  enforceCommercialTerms?: boolean;
  tenantId: string;
  createdByUserId?: string;
  treasuryAccountId?: string;
  customerId?: string;
  warehouseId?: string;
  invoiceKind?: "NORMAL" | "EXPORT" | "REIMBURSEMENT";
  dueDate?: string;
  shipmentGuideId?: string;
  exportData?: Record<string, unknown>;
  reimbursementData?: Record<string, unknown>;
  establishmentId?: string;
  issuePointId?: string;
  paymentMethod: LightweightPaymentMethod;
  paidAmount?: number;
  referenceNumber?: string;
  voucherNumber?: string;
  batchNumber?: string;
  cashReceived?: number;
  requestKey?: string;
  sriPaymentCode?: string;
  notes?: string;
  payments?: SalePaymentInput[];
  items: Array<{
    productId: string;
    quantity: number;
    discountAmount?: number;
    unitPrice?: number;
    description?: string;
  }>;
};

type ListInput = {
  search?: string;
  take?: number;
  type?: LightweightProductType;
  status?: "active" | "inactive";
  categoryId?: string;
  stock?: "low" | "out";
};

type CustomerListInput = {
  search?: string;
  take?: number;
  status?: "active" | "inactive";
  fiscalStatus?: "ready" | "pending";
};

type AddSalePaymentInput = {
  tenantId: string;
  createdByUserId?: string;
  treasuryAccountId?: string;
  saleId: string;
  method: LightweightPaymentMethod;
  amount: number;
  requestKey?: string;
  cashReceived?: number;
  referenceNumber?: string;
  voucherNumber?: string;
  batchNumber?: string;
};

function assertPositiveMoney(value: number, field: string) {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${field} debe ser un numero positivo.`);
  }
}

const SRI_PAYMENT_CODES = new Set(["01", "16", "17", "18", "19", "20", "21"]);

function normalizeSriPaymentCode(value: string | undefined) {
  const code = value?.trim() || "01";
  if (!SRI_PAYMENT_CODES.has(code)) {
    throw new Error("La forma de pago SRI no es válida.");
  }
  return code;
}

function assertPositiveInteger(value: number, field: string) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${field} debe ser un entero mayor a cero.`);
  }
}

async function assertLimitAvailable(
  tenantId: string,
  limitKey: "products" | "customers" | "receipts",
  currentCount: number,
) {
  if (isUnlimitedCommercialVolume(limitKey)) return;
  const limit = await getLimit(tenantId, limitKey);

  if (currentCount >= limit) {
    if (limitKey === "products") {
      throw new Error(`Alcanzaste el límite de ${limit} productos de tu plan.`);
    }
    throw new Error(`Alcanzaste el límite de ${limit} registros de tu plan.`);
  }
}

function normalizeSearch(search: string | undefined) {
  return search?.trim() || undefined;
}

function clampTake(take: number | undefined) {
  if (!take || !Number.isFinite(take)) {
    return 50;
  }

  return Math.min(Math.max(Math.floor(take), 1), 50);
}

export async function listProducts(tenantId: string, input: ListInput = {}) {
  const prisma = getPrismaClient();
  const search = normalizeSearch(input.search);

  return prisma.lightweightProduct.findMany({
    where: {
      tenantId,
      ...(input.type ? { type: input.type } : {}),
      ...(input.status ? { isActive: input.status === "active" } : {}),
      ...(input.categoryId ? { categoryId: input.categoryId } : {}),
      ...(input.stock === "out"
        ? { trackInventory: true, stock: { lte: 0 } }
        : {}),
      ...(input.stock === "low"
        ? { trackInventory: true, stock: { gt: 0 } }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { barcode: { contains: search, mode: "insensitive" } },
              { primaryCode: { contains: search, mode: "insensitive" } },
              { auxiliaryCode: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      category: true,
      comboItems: { include: { componentProduct: true } },
    },
    orderBy: { name: "asc" },
    take: clampTake(input.take),
  });
}

async function validateProductReferences(
  input: ProductCatalogInput,
  productId?: string,
) {
  const prisma = getPrismaClient();
  if (!Object.values(LightweightProductType).includes(input.type ?? "PRODUCT"))
    throw new Error("El tipo de item no es valido.");
  if (!Object.values(LightweightProductUnit).includes(input.unit ?? "UNIT"))
    throw new Error("La unidad no es valida.");
  assertPositiveMoney(input.price, "El PVP1");
  if (input.price2 !== undefined) assertPositiveMoney(input.price2, "El PVP2");
  if (input.price3 !== undefined) assertPositiveMoney(input.price3, "El PVP3");
  if (input.cost !== undefined) assertPositiveMoney(input.cost, "El costo");
  if (
    input.stock !== undefined &&
    (!Number.isInteger(input.stock) || input.stock < 0)
  )
    throw new Error("El stock debe ser un entero mayor o igual a cero.");
  if (
    input.minStock !== undefined &&
    (!Number.isInteger(input.minStock) || input.minStock < 0)
  )
    throw new Error("El stock minimo debe ser un entero mayor o igual a cero.");
  if (![0, 8, 15].includes(input.taxRate ?? 0))
    throw new Error("La tarifa de IVA no es valida para el catalogo actual.");
  if (input.iceEnabled) {
    if (!input.iceCode?.trim())
      throw new Error("El codigo ICE es requerido cuando aplica ICE.");
    if (input.iceRate === undefined)
      throw new Error("La tarifa ICE es requerida cuando aplica ICE.");
    assertPositiveMoney(input.iceRate, "La tarifa ICE");
  }
  const primaryCode = input.primaryCode.trim();
  if (!primaryCode) throw new Error("El codigo principal es requerido.");
  const duplicate = await prisma.lightweightProduct.findFirst({
    where: {
      tenantId: input.tenantId,
      ...(productId ? { id: { not: productId } } : {}),
      OR: [
        { primaryCode },
        ...(input.barcode?.trim() ? [{ barcode: input.barcode.trim() }] : []),
      ],
    },
    select: { primaryCode: true, barcode: true },
  });
  if (duplicate?.primaryCode === primaryCode)
    throw new Error("El codigo principal ya existe.");
  if (duplicate) throw new Error("El codigo de barras ya existe.");
  if (input.categoryId) {
    const category = await prisma.lightweightProductCategory.findFirst({
      where: { id: input.categoryId, tenantId: input.tenantId },
    });
    if (!category) throw new Error("La categoria no pertenece a este negocio.");
  }
  if ((input.type ?? "PRODUCT") === "COMBO") {
    if (!input.comboItems?.length)
      throw new Error("Agrega al menos un componente al combo.");
    const ids = [
      ...new Set(input.comboItems.map((item) => item.componentProductId)),
    ];
    if (ids.length !== input.comboItems.length)
      throw new Error("No repitas componentes dentro del combo.");
    if (ids.includes(productId ?? ""))
      throw new Error("Un combo no puede contenerse a si mismo.");
    input.comboItems.forEach((item) => {
      if (!Number.isInteger(item.quantity) || item.quantity <= 0)
        throw new Error(
          "La cantidad de cada componente debe ser un entero mayor a cero.",
        );
    });
    const count = await prisma.lightweightProduct.count({
      where: {
        tenantId: input.tenantId,
        id: { in: ids },
        type: { not: "COMBO" },
        isActive: true,
      },
    });
    if (count !== ids.length)
      throw new Error(
        "Uno o mas componentes no son validos para este negocio.",
      );
  }
}

export async function createProduct(input: ProductCatalogInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const prisma = getPrismaClient();
  const name = input.name.trim();

  if (!name) {
    throw new Error("El nombre del producto es requerido.");
  }
  await validateProductReferences(input);

  assertPositiveMoney(input.price, "El precio");

  if (input.cost !== undefined) {
    assertPositiveMoney(input.cost, "El costo");
  }

  if (input.stock !== undefined && input.stock < 0) {
    throw new Error("El stock no puede ser negativo.");
  }

  const type = input.type ?? "PRODUCT";
  return prisma.$transaction(
    async (tx) => {
      const count = await tx.lightweightProduct.count({
        where: { tenantId: input.tenantId },
      });
      await assertLimitAvailable(input.tenantId, "products", count);

      return tx.lightweightProduct.create({
        data: {
          tenantId: input.tenantId,
          name,
          type,
          primaryCode: input.primaryCode.trim(),
          auxiliaryCode: input.auxiliaryCode?.trim() || undefined,
          description: input.description?.trim() || undefined,
          price: new Prisma.Decimal(input.price),
          price2:
            input.price2 === undefined
              ? undefined
              : new Prisma.Decimal(input.price2),
          price3:
            input.price3 === undefined
              ? undefined
              : new Prisma.Decimal(input.price3),
          cost:
            input.cost === undefined
              ? undefined
              : new Prisma.Decimal(input.cost),
          isActive: input.isActive ?? true,
          trackInventory:
            type === "PRODUCT" ? (input.trackInventory ?? true) : false,
          unit: input.unit ?? (type === "SERVICE" ? "SERVICE" : "UNIT"),
          categoryId: input.categoryId || undefined,
          stock:
            type === "PRODUCT" && (input.trackInventory ?? true)
              ? (input.stock ?? 0)
              : 0,
          minStock: input.minStock,
          barcode: input.barcode?.trim() || undefined,
          expiresAt: input.expiresAt,
          taxRate: new Prisma.Decimal(input.taxRate ?? 0),
          iceEnabled: input.iceEnabled ?? false,
          iceCode: input.iceEnabled
            ? input.iceCode?.trim() || undefined
            : undefined,
          iceRate:
            input.iceEnabled && input.iceRate !== undefined
              ? new Prisma.Decimal(input.iceRate)
              : undefined,
          comboItems:
            type === "COMBO"
              ? {
                  create: input.comboItems!.map((item) => ({
                    componentProductId: item.componentProductId,
                    quantity: item.quantity,
                  })),
                }
              : undefined,
        },
        include: { category: true, comboItems: true },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

export async function updateProduct(input: UpdateProductInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const prisma = getPrismaClient();
  const existing = await prisma.lightweightProduct.findFirst({
    where: {
      id: input.productId,
      tenantId: input.tenantId,
    },
    include: { comboItems: true },
  });

  if (!existing) {
    throw new Error("Producto no encontrado.");
  }

  const merged: ProductCatalogInput = {
    ...input,
    tenantId: input.tenantId,
    name: input.name ?? existing.name,
    type: input.type ?? existing.type,
    primaryCode: input.primaryCode ?? existing.primaryCode ?? "",
    price: input.price ?? Number(existing.price),
    price2:
      input.price2 ??
      (existing.price2 === null ? undefined : Number(existing.price2)),
    price3:
      input.price3 ??
      (existing.price3 === null ? undefined : Number(existing.price3)),
    cost:
      input.cost ??
      (existing.cost === null ? undefined : Number(existing.cost)),
    stock: input.stock ?? existing.stock,
    minStock: input.minStock ?? existing.minStock ?? undefined,
    taxRate: input.taxRate ?? Number(existing.taxRate),
    unit: input.unit ?? existing.unit,
    iceEnabled: input.iceEnabled ?? existing.iceEnabled,
    iceCode: input.iceCode ?? existing.iceCode ?? undefined,
    iceRate:
      input.iceRate ??
      (existing.iceRate === null ? undefined : Number(existing.iceRate)),
    comboItems:
      input.comboItems ??
      existing.comboItems.map((item) => ({
        componentProductId: item.componentProductId,
        quantity: item.quantity,
      })),
  };
  await validateProductReferences(merged, input.productId);

  const data: Prisma.LightweightProductUpdateInput = {};

  if (input.type !== undefined) data.type = input.type;
  if (input.primaryCode !== undefined)
    data.primaryCode = input.primaryCode.trim();
  if (input.auxiliaryCode !== undefined)
    data.auxiliaryCode = input.auxiliaryCode.trim() || null;
  if (input.description !== undefined)
    data.description = input.description.trim() || null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.unit !== undefined) data.unit = input.unit;
  if (input.categoryId !== undefined)
    data.category = input.categoryId
      ? { connect: { id: input.categoryId } }
      : { disconnect: true };

  if (input.name !== undefined) {
    const name = input.name.trim();

    if (!name) {
      throw new Error("El nombre del producto es requerido.");
    }

    data.name = name;
  }

  if (input.price !== undefined) {
    assertPositiveMoney(input.price, "El precio");
    data.price = new Prisma.Decimal(input.price);
  }

  if (input.cost !== undefined) {
    assertPositiveMoney(input.cost, "El costo");
    data.cost = new Prisma.Decimal(input.cost);
  }
  if (input.price2 !== undefined)
    data.price2 = new Prisma.Decimal(input.price2);
  if (input.price3 !== undefined)
    data.price3 = new Prisma.Decimal(input.price3);

  if (input.minStock !== undefined) {
    if (input.minStock < 0) {
      throw new Error("El stock minimo no puede ser negativo.");
    }

    data.minStock = input.minStock;
  }

  if (input.barcode !== undefined) {
    data.barcode = input.barcode.trim() || null;
  }

  if (input.expiresAt !== undefined) {
    data.expiresAt = input.expiresAt;
  }

  if (input.taxRate !== undefined) {
    assertPositiveMoney(input.taxRate, "La tasa de IVA");
    data.taxRate = new Prisma.Decimal(input.taxRate);
  }

  if (input.iceEnabled !== undefined) data.iceEnabled = input.iceEnabled;
  if (input.iceCode !== undefined) data.iceCode = input.iceCode.trim() || null;
  if (input.iceRate !== undefined)
    data.iceRate = new Prisma.Decimal(input.iceRate);
  const finalType = input.type ?? existing.type;
  data.trackInventory =
    finalType === "PRODUCT"
      ? (input.trackInventory ?? existing.trackInventory)
      : false;
  if (finalType !== "PRODUCT") data.stock = 0;
  if (finalType === "COMBO" && input.comboItems) {
    data.comboItems = {
      deleteMany: {},
      create: input.comboItems.map((item) => ({
        componentProductId: item.componentProductId,
        quantity: item.quantity,
      })),
    };
  } else if (finalType !== "COMBO") {
    data.comboItems = { deleteMany: {} };
  }

  return prisma.lightweightProduct.update({
    where: { id: input.productId },
    data,
    include: { category: true, comboItems: true },
  });
}

export async function adjustProductStock(input: AdjustStockInput) {
  await requireTenantOperationalAccess(input.tenantId);
  assertPositiveInteger(Math.abs(input.quantity), "El ajuste");

  const prisma = getPrismaClient();

  return prisma.$transaction(async (tx) => {
    await lockInventory(tx, input.tenantId);
    if (await tx.inventoryReservation.count({ where: { tenantId: input.tenantId, productId: input.productId, expiresAt: { gt: new Date() } } })) throw new Error("Este producto tiene reservas vigentes. Usa el ajuste por bodega.");
    const product = await tx.lightweightProduct.findFirst({
      where: {
        id: input.productId,
        tenantId: input.tenantId,
      },
    });

    if (!product) {
      throw new Error("Producto no encontrado.");
    }

    const nextStock = product.stock + input.quantity;

    if (nextStock < 0) {
      throw new Error("El ajuste dejaria stock negativo.");
    }

    const updated = await tx.lightweightProduct.update({
      where: { id: product.id },
      data: { stock: nextStock },
    });

    await tx.lightweightStockMovement.create({
      data: {
        tenantId: input.tenantId,
        productId: product.id,
        type: "adjustment",
        quantity: input.quantity,
      },
    });

    return updated;
  });
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeCustomerEmails(
  primary: string | undefined,
  additional: string[] | undefined,
) {
  const emails = [primary, ...(additional ?? [])]
    .map((email) => email?.trim().toLowerCase())
    .filter((email): email is string => Boolean(email));
  if (emails.length > 5)
    throw new Error("Puedes registrar un maximo de 5 correos.");
  if (new Set(emails).size !== emails.length)
    throw new Error("No repitas correos dentro del mismo cliente.");
  if (emails.some((email) => !EMAIL_PATTERN.test(email)))
    throw new Error("Uno o mas correos no tienen un formato valido.");
  return emails;
}

function normalizeCustomerPhones(
  primary: string | undefined,
  additional: string[] | undefined,
) {
  const phones = [primary, ...(additional ?? [])]
    .map((phone) => phone?.trim())
    .filter((phone): phone is string => Boolean(phone));
  if (phones.length > 3)
    throw new Error("Puedes registrar un máximo de 3 teléfonos.");
  if (new Set(phones).size !== phones.length)
    throw new Error("No repitas teléfonos dentro del mismo cliente.");
  return phones;
}

async function validateCustomerInternalCode(tenantId: string, internalCode: string | null, customerId?: string) {
  if (!internalCode) return;
  const duplicate = await getPrismaClient().lightweightCustomer.findFirst({
    where: { tenantId, internalCode, ...(customerId ? { id: { not: customerId } } : {}) },
    select: { id: true },
  });
  if (duplicate) throw new Error("Ya existe un cliente con este código interno en tu empresa.");
}

async function validateCustomerFiscalInput(
  tenantId: string,
  type: LightweightCustomerIdentificationType | null | undefined,
  value: string | undefined,
  customerId?: string,
) {
  if (!type && !value?.trim()) return null;
  if (!type || !value?.trim())
    throw new Error("Completa el tipo y la identificacion fiscal.");
  const identification = validateCustomerIdentification(type, value);
  const duplicate = await getPrismaClient().lightweightCustomer.findFirst({
    where: {
      tenantId,
      identification,
      ...(customerId ? { id: { not: customerId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate)
    throw new Error("Ya existe un cliente con esta identificacion.");
  return normalizeCustomerIdentification(type, identification);
}

export async function listCustomers(
  tenantId: string,
  input: CustomerListInput = {},
) {
  const prisma = getPrismaClient();
  const search = normalizeSearch(input.search);

  return prisma.lightweightCustomer.findMany({
    where: {
      tenantId,
      ...(input.status ? { isActive: input.status === "active" } : {}),
      ...(input.fiscalStatus === "ready"
        ? { identificationType: { not: null }, identification: { not: null } }
        : {}),
      ...(input.fiscalStatus === "pending"
        ? {
            NOT: {
              identificationType: { not: null },
              identification: { not: null },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { phone: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
              { identification: { contains: search, mode: "insensitive" } },
              { additionalEmails: { has: search.toLowerCase() } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: clampTake(input.take),
  });
}

export async function createCustomer(input: CreateCustomerInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const prisma = getPrismaClient();
  const name = input.name.trim();

  if (!name) {
    throw new Error("El nombre del cliente es requerido.");
  }

  const emails = normalizeCustomerEmails(input.email, input.additionalEmails);
  const phones = normalizeCustomerPhones(input.phone, input.phoneNumbers);
  const internalCode = normalizeCustomerInternalCode(input.internalCode);
  await validateCustomerInternalCode(input.tenantId, internalCode);
  const identification = await validateCustomerFiscalInput(
    input.tenantId,
    input.identificationType,
    input.identification,
  );

  const count = await prisma.lightweightCustomer.count({
    where: { tenantId: input.tenantId },
  });
  await assertLimitAvailable(input.tenantId, "customers", count);

  return prisma.lightweightCustomer.create({
    data: {
      tenantId: input.tenantId,
      name,
      tradeName: input.tradeName?.trim() || undefined,
      internalCode,
      phone: phones[0],
      phoneNumbers: phones.slice(1),
      email: emails[0],
      additionalEmails: emails.slice(1),
      address: input.address?.trim() || undefined,
      country: input.country?.trim() || "Ecuador",
      province: input.province?.trim() || undefined,
      city: input.city?.trim() || undefined,
      parish: input.parish?.trim() || undefined,
      sector: input.sector?.trim() || undefined,
      zone: input.zone?.trim() || undefined,
      customerType: input.customerType?.trim() || undefined,
      customerOrigin: input.customerOrigin?.trim() || undefined,
      groupName: input.groupName?.trim() || undefined,
      assignedSellerId: input.assignedSellerId?.trim() || undefined,
      isRelated: input.isRelated ?? false,
      isForeign: input.isForeign ?? false,
      invoiceThirdParty: input.invoiceThirdParty ?? false,
      identificationType: input.identificationType ?? undefined,
      identification,
      taxpayerStatus: input.taxpayerStatus?.trim() || undefined,
      taxpayerLegalName: input.taxpayerLegalName?.trim() || undefined,
      taxpayerTradeName: input.taxpayerTradeName?.trim() || undefined,
      taxpayerType: input.taxpayerType?.trim() || undefined,
      economicActivity: input.economicActivity?.trim() || undefined,
      taxDataSource: input.taxDataSource?.trim() || undefined,
      taxDataQueriedAt: input.taxDataQueriedAt ?? undefined,
      notes: input.notes?.trim() || undefined,
      isActive: input.isActive ?? true,
      gender: input.gender?.trim() || undefined,
      relatedCustomerId: input.relatedCustomerId || undefined,
      invoiceThirdPartyCustomerId: input.invoiceThirdPartyCustomerId || undefined,
    },
  });
}

export async function updateCustomer(input: UpdateCustomerInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const prisma = getPrismaClient();
  const existing = await prisma.lightweightCustomer.findFirst({
    where: {
      id: input.customerId,
      tenantId: input.tenantId,
    },
    select: {
      id: true,
      identificationType: true,
      identification: true,
      email: true,
      additionalEmails: true,
      phone: true,
      phoneNumbers: true,
    },
  });

  if (!existing) {
    throw new Error("Cliente no encontrado.");
  }

  const data: Prisma.LightweightCustomerUncheckedUpdateInput = {};

  if (input.internalCode !== undefined) {
    const internalCode = normalizeCustomerInternalCode(input.internalCode);
    await validateCustomerInternalCode(input.tenantId, internalCode, input.customerId);
    data.internalCode = internalCode;
  }

  if (
    input.identificationType !== undefined ||
    input.identification !== undefined
  ) {
    const type =
      input.identificationType === undefined
        ? existing.identificationType
        : input.identificationType;
    data.identificationType = type;
    data.identification = await validateCustomerFiscalInput(
      input.tenantId,
      type,
      input.identification ?? existing.identification ?? undefined,
      input.customerId,
    );
  }

  if (input.name !== undefined) {
    const name = input.name.trim();

    if (!name) {
      throw new Error("El nombre del cliente es requerido.");
    }

    data.name = name;
  }

  if (input.phone !== undefined || input.phoneNumbers !== undefined) {
    const phones = normalizeCustomerPhones(
      input.phone ?? existing.phone ?? undefined,
      input.phoneNumbers ?? existing.phoneNumbers,
    );
    data.phone = phones[0] ?? null;
    data.phoneNumbers = phones.slice(1);
  }

  if (input.email !== undefined || input.additionalEmails !== undefined) {
    const emails = normalizeCustomerEmails(
      input.email ?? existing.email ?? undefined,
      input.additionalEmails ?? existing.additionalEmails,
    );
    data.email = emails[0] ?? null;
    data.additionalEmails = emails.slice(1);
  }

  if (input.address !== undefined) {
    data.address = input.address.trim() || null;
  }
  if (input.country !== undefined)
    data.country = input.country.trim() || "Ecuador";
  for (const field of [
    "tradeName",
    "province",
    "city",
    "parish",
    "sector",
    "zone",
    "customerType",
    "customerOrigin",
    "groupName",
    "assignedSellerId",
    "taxpayerStatus",
    "taxpayerLegalName",
    "taxpayerTradeName",
    "taxpayerType",
    "economicActivity",
    "taxDataSource",
  ] as const) {
    if (input[field] !== undefined) data[field] = input[field]?.trim() || null;
  }
  if (input.taxDataQueriedAt !== undefined)
    data.taxDataQueriedAt = input.taxDataQueriedAt;
  if (input.isRelated !== undefined) data.isRelated = input.isRelated;
  if (input.isForeign !== undefined) data.isForeign = input.isForeign;
  if (input.invoiceThirdParty !== undefined)
    data.invoiceThirdParty = input.invoiceThirdParty;
  if (input.notes !== undefined) data.notes = input.notes.trim() || null;
  if (input.isActive !== undefined) data.isActive = input.isActive;
  if (input.gender !== undefined) data.gender = input.gender?.trim() || null;
  if (input.relatedCustomerId !== undefined)
    data.relatedCustomerId = input.relatedCustomerId || null;
  if (input.invoiceThirdPartyCustomerId !== undefined)
    data.invoiceThirdPartyCustomerId =
      input.invoiceThirdPartyCustomerId || null;

  return prisma.lightweightCustomer.update({
    where: { id: input.customerId },
    data,
  });
}

function buildSalesWhere(
  tenantId: string,
  input: {
    status?: "all" | "paid" | "pending" | "canceled";
    customerId?: string;
  },
): Prisma.LightweightSaleWhereInput {
  const status = input.status ?? "all";
  return {
    tenantId,
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(status === "paid" ? { paymentStatus: "paid", status: { not: "canceled" as LightweightSaleStatus } } : {}),
    ...(status === "pending"
      ? {
          status: { not: "canceled" as LightweightSaleStatus },
          paymentStatus: {
            in: ["pending", "partial"] as LightweightPaymentStatus[],
          },
        }
      : {}),
    ...(status === "canceled" ? { status: "canceled" } : {}),
  };
}

export async function countSales(
  tenantId: string,
  input: {
    status?: "all" | "paid" | "pending" | "canceled";
    customerId?: string;
  } = {},
): Promise<number> {
  const prisma = getPrismaClient();
  return prisma.lightweightSale.count({
    where: buildSalesWhere(tenantId, input),
  });
}

export async function countActiveSales(tenantId: string): Promise<number> {
  const prisma = getPrismaClient();
  return prisma.lightweightSale.count({
    where: { tenantId, status: { not: "canceled" } },
  });
}

export async function listSales(
  tenantId: string,
  input: {
    status?: "all" | "paid" | "pending" | "canceled";
    customerId?: string;
    page?: number;
    perPage?: number;
  } = {},
) {
  const prisma = getPrismaClient();
  const perPage = Math.min(input.perPage ?? 20, 50);
  const page = Math.max(input.page ?? 1, 1);

  return prisma.lightweightSale.findMany({
    where: buildSalesWhere(tenantId, input),
    include: {
      customer: true,
      items: {
        include: { product: true },
      },
      payments: true,
    },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * perPage,
    take: perPage,
  });
}

export async function getSaleById(tenantId: string, saleId: string) {
  const prisma = getPrismaClient();

  return prisma.lightweightSale.findFirst({
    where: {
      id: saleId,
      tenantId,
    },
    include: {
      customer: true,
      items: {
        include: {
          product: true,
        },
      },
      payments: true,
      tenant: true,
    },
  });
}

function resolvePaymentStatus(
  total: Prisma.Decimal,
  paidAmount: Prisma.Decimal,
): LightweightPaymentStatus {
  if (paidAmount.greaterThanOrEqualTo(total)) return "paid";
  if (paidAmount.equals(0)) {
    return "pending";
  }

  if (paidAmount.lessThan(total)) {
    return "partial";
  }

  return "paid";
}

function resolveSaleStatus(
  paymentStatus: LightweightPaymentStatus,
): LightweightSaleStatus {
  return paymentStatus === "paid" ? "paid" : "open";
}

export async function createSale(input: CreateSaleInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const prisma = getPrismaClient();

  if (input.items.length === 0) {
    throw new Error("La venta debe tener al menos un item.");
  }

  for (const item of input.items) {
    assertPositiveInteger(item.quantity, "La cantidad");
  }

  const requestKey = saleRequestKey(input.requestKey);
  const requestFingerprint = saleRequestFingerprint({ ...input, createdByUserId: undefined });
  const treasury = await prepareTreasuryIntegration(input.tenantId, input.createdByUserId, input.treasuryAccountId);

  // Resolve warehouse: explicit > default from settings > isDefault > first active
  let resolvedWarehouseId: string | null = null;
  if (input.warehouseId) {
    const wh = await prisma.inventoryWarehouse.findFirst({
      where: { id: input.warehouseId, tenantId: input.tenantId, active: true },
      select: { id: true },
    });
    if (!wh) throw new Error("Almacén no encontrado o no pertenece a este tenant.");
    resolvedWarehouseId = wh.id;
  }

  return prisma.$transaction(async (tx) => {
    if (requestKey) {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.tenantId}), hashtext(${`pos-sale:${requestKey}`}))::text`;
      const previous = await tx.auditLog.findFirst({ where: { tenantId: input.tenantId, action: "pos.sale_created", entityType: "SaleRequest", entityId: requestKey } });
      if (previous) {
        const metadata = previous.metadata as Prisma.JsonObject;
        if (metadata.requestFingerprint !== requestFingerprint) throw new Error("La clave de operación ya se utilizó con otros datos.");
        const existing = await tx.lightweightSale.findFirst({ where: { tenantId: input.tenantId, id: String(metadata.saleId) }, include: { customer: true, items: { include: { product: true } }, payments: true } });
        if (!existing) throw new Error("La venta registrada ya no está disponible.");
        return existing;
      }
    }
    await lockInventory(tx, input.tenantId);
    if (!resolvedWarehouseId) resolvedWarehouseId = (await tx.inventoryWarehouse.findFirst({ where: { tenantId: input.tenantId, active: true, isDefault: true } }))?.id ?? null;
    if (input.sourceOrderId) await consumeOrderReservation(tx, { ...input, sourceOrderId: input.sourceOrderId, warehouseId: resolvedWarehouseId ?? undefined });
    const saleCount = await tx.lightweightSale.count({ where: { tenantId: input.tenantId, status: { not: "canceled" } } });
    await assertLimitAvailable(input.tenantId, "receipts", saleCount);
    const productIds = [...new Set(input.items.map((item) => item.productId))];
    const products = await tx.lightweightProduct.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: productIds },
        isActive: true,
      },
      include: { comboItems: { include: { componentProduct: true } } },
    });
    const productById = new Map(
      products.map((product) => [product.id, product]),
    );

    if (products.length !== productIds.length) {
      throw new Error("Uno o mas productos no pertenecen a este tenant.");
    }

    if (input.customerId) {
      const customer = await tx.lightweightCustomer.findFirst({
        where: {
          id: input.customerId,
          tenantId: input.tenantId,
        },
        select: { id: true },
      });

      if (!customer) {
        throw new Error("El cliente no pertenece a este tenant.");
      }
    }

    // Validate warehouse stock if specific warehouse
    if (resolvedWarehouseId) {
      for (const item of input.items) {
        const product = productById.get(item.productId);
        if (!product || !product.trackInventory) continue;
        if (product.type === "COMBO") {
          for (const ci of product.comboItems) {
            if (!ci.componentProduct.trackInventory) continue;
            const required = Number(ci.quantity) * item.quantity;
            const bal = await tx.inventoryStockBalance.findUnique({
              where: {
                tenantId_warehouseId_productId: {
                  tenantId: input.tenantId,
                  warehouseId: resolvedWarehouseId,
                  productId: ci.componentProductId,
                },
              },
            });
            if (!bal || Number(bal.quantity) < required) {
              throw new Error(`Stock insuficiente para ${ci.componentProduct.name} en el almacén seleccionado.`);
            }
          }
        } else {
          const bal = await tx.inventoryStockBalance.findUnique({
            where: {
              tenantId_warehouseId_productId: {
                tenantId: input.tenantId,
                warehouseId: resolvedWarehouseId,
                productId: item.productId,
              },
            },
          });
          if (!bal || Number(bal.quantity) < item.quantity) {
            throw new Error(`Stock insuficiente para ${product.name} en el almacén seleccionado.`);
          }
        }
      }
    }

    let subtotal = new Prisma.Decimal(0);
    let taxTotal = new Prisma.Decimal(0);
    let discountTotal = new Prisma.Decimal(0);

    const saleItems = input.items.map((item) => {
      const product = productById.get(item.productId);

      if (!product) {
        throw new Error("Producto no encontrado.");
      }

      if (
        product.type === "PRODUCT" &&
        product.trackInventory &&
        product.stock < item.quantity
      ) {
        throw new Error(`Stock insuficiente para ${product.name}.`);
      }

      if (product.type === "COMBO") {
        for (const comboItem of product.comboItems) {
          const required = Number(comboItem.quantity) * item.quantity;
          if (
            comboItem.componentProduct.trackInventory &&
            comboItem.componentProduct.stock < required
          ) {
            throw new Error(
              `Stock insuficiente para ${comboItem.componentProduct.name}, componente de ${product.name}.`,
            );
          }
        }
      }

      const unitPrice =
        item.unitPrice === undefined
          ? product.price
          : new Prisma.Decimal(item.unitPrice);
      assertPositiveMoney(Number(unitPrice), "El precio");
      const discountAmount = salePaymentMoney(item.discountAmount ?? 0, "El descuento", true);
      if (discountAmount.gt(unitPrice.mul(item.quantity))) throw new Error("El descuento supera el importe del ítem.");
      const taxRate = product.taxRate;
      const calc = calculateLine({ quantity: item.quantity, unitPrice, discountAmount, taxRate });

      const lineSubtotal = calc.lineSubtotal.toDecimalPlaces(2);
      subtotal = subtotal.add(lineSubtotal);
      taxTotal = taxTotal.add(calc.taxAmount);
      discountTotal = discountTotal.add(discountAmount);

      return {
        product,
        quantity: item.quantity,
        price: unitPrice,
        description: item.description?.trim() || null,
        discountAmount,
        taxRate,
        taxAmount: calc.taxAmount,
        total: calc.lineTotal,
        unitCost: product.cost,
        taxCategory: product.taxCategory ?? null,
      };
    });

    const total = subtotal.add(taxTotal);

    const paymentResolution = validateSalePayments(total, input);
    const resolvedPayments = paymentResolution.payments;
    const paidAmount = paymentResolution.paid;

    const paymentStatus = resolvePaymentStatus(total, paidAmount);
    const status = resolveSaleStatus(paymentStatus);
    const balanceImpact = total.sub(paidAmount);

    if (balanceImpact.greaterThan(0) && !input.customerId) {
      throw new Error("Las ventas fiadas requieren un cliente.");
    }

    if (input.enforceCommercialTerms && input.customerId) {
      const customer = await tx.lightweightCustomer.findFirstOrThrow({ where: { id: input.customerId, tenantId: input.tenantId } });
      if (!customer.isActive || customer.commercialBlocked) throw new Error("Cliente bloqueado para operaciones comerciales.");
      if (balanceImpact.gt(0) && (customer.prepaymentRequired || !customer.dispatchWithoutAdvance || !customer.creditTermsDays || customer.creditLimit == null || customer.balance.add(balanceImpact).gt(customer.creditLimit))) throw new Error("El cliente requiere pago anticipado o no dispone de crédito autorizado suficiente.");
    }
    const creditPayment = resolvedPayments.find((p) => p.method === "credit");
    const saleDueDate = creditPayment?.dueDate
      ?? paymentDate(input.dueDate) ?? null;

    const sale = await tx.lightweightSale.create({
      data: {
        tenantId: input.tenantId,
        customerId: input.customerId,
        warehouseId: resolvedWarehouseId,
        invoiceKind: input.invoiceKind ?? "NORMAL",
        dueDate: saleDueDate,
        shipmentGuideId: input.shipmentGuideId,
        exportData: input.exportData ? (input.exportData as Prisma.InputJsonValue) : undefined,
        reimbursementData: input.reimbursementData ? (input.reimbursementData as Prisma.InputJsonValue) : undefined,
        establishmentId: input.establishmentId,
        issuePointId: input.issuePointId,
        status,
        subtotal,
        taxTotal,
        discountTotal,
        total,
        paymentStatus,
        sriPaymentCode: normalizeSriPaymentCode(input.sriPaymentCode),
        notes: input.notes?.trim() || null,
        items: {
          create: saleItems.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            price: item.price,
            discountAmount: item.discountAmount,
            taxRate: item.taxRate,
            taxAmount: item.taxAmount,
            total: item.total,
            description: item.description,
            unitCost: item.unitCost,
            taxCategory: item.taxCategory,
          })),
        },
        payments: {
          create: resolvedPayments.map((p) => ({
            method: p.method,
            amount: p.amount,
            treasuryAccountId: p.treasuryAccountId,
            referenceNumber: p.referenceNumber,
            batchNumber: p.batchNumber,
            voucherNumber: p.voucherNumber,
            dueDate: p.dueDate,
          })),
        },
      },
      include: {
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });

    const resolvedDemand = await buildInventoryDemand(tx, input.tenantId, saleItems.map(item => ({ productId: item.product.id, quantity: item.quantity })));
    const inventoryDemand = new Map([...resolvedDemand].map(([id, quantity]) => [id, quantity.toNumber()]));
    if (input.enforceCommercialTerms && inventoryDemand.size && !resolvedWarehouseId) throw new Error("Selecciona una bodega activa para registrar la venta de inventario.");

    const inventoryProducts = await tx.lightweightProduct.findMany({
      where: {
        tenantId: input.tenantId,
        id: { in: [...inventoryDemand.keys()] },
      },
      select: { id: true, name: true, stock: true },
    });
    for (const product of inventoryProducts) {
      if (product.stock < (inventoryDemand.get(product.id) ?? 0)) {
        throw new Error(`Stock insuficiente para ${product.name}.`);
      }
    }

    // Aggregate duplicate lines and shared combo components before checking.
    for (const [productId, quantity] of inventoryDemand) {
      const reserved = await tx.inventoryReservation.aggregate({ where: { tenantId: input.tenantId, productId, ...(resolvedWarehouseId ? { warehouseId: resolvedWarehouseId } : {}), expiresAt: { gt: new Date() } }, _sum: { quantity: true } });
      if (resolvedWarehouseId) {
        const balance = await tx.inventoryStockBalance.findUnique({ where: { tenantId_warehouseId_productId: { tenantId: input.tenantId, warehouseId: resolvedWarehouseId, productId } } });
        if (!balance || balance.quantity.sub(reserved._sum.quantity ?? 0).lt(quantity)) throw new Error("Stock disponible insuficiente en la bodega seleccionada.");
      } else if (Number(reserved._sum.quantity ?? 0) > 0) throw new Error("Selecciona una bodega para respetar las reservas vigentes.");
    }
    if (input.sourceOrderId) await tx.salesOrder.update({ where: { id: input.sourceOrderId, tenantId: input.tenantId }, data: { status: "CONVERTED", convertedSaleId: sale.id } });
    for (const [productId, quantity] of inventoryDemand) {
      await tx.lightweightProduct.update({
        where: { id: productId },
        data: {
          stock: {
            decrement: quantity,
          },
        },
      });
      await tx.lightweightStockMovement.create({
        data: {
          tenantId: input.tenantId,
          productId,
          type: "sale",
          quantity: -quantity,
        },
      });
    }

    {
      const warehouseId = resolvedWarehouseId
        ?? (await tx.inventoryWarehouse.findFirst({
            where: { tenantId: input.tenantId, isDefault: true },
          }))?.id;
      if (warehouseId) {
        for (const [productId, quantity] of inventoryDemand) {
          await tx.inventoryMovement.create({
            data: {
              tenantId: input.tenantId,
              productId,
              warehouseId,
              direction: "OUT",
              movementType: "SALE",
              quantity: new Prisma.Decimal(quantity),
              date: new Date(),
              sourceType: "SALE",
              sourceId: sale.id,
              createdByUserId: input.createdByUserId ?? "system",
            },
          });
          await tx.inventoryStockBalance.upsert({
            where: {
              tenantId_warehouseId_productId: {
                tenantId: input.tenantId,
                warehouseId,
                productId,
              },
            },
            create: {
              tenantId: input.tenantId,
              productId,
              warehouseId,
              quantity: new Prisma.Decimal(-quantity),
            },
            update: {
              quantity: { decrement: new Prisma.Decimal(quantity) },
            },
          });
        }
      }
    }

    if (input.customerId && balanceImpact.greaterThan(0)) {
      await tx.lightweightCustomer.update({
        where: { id: input.customerId },
        data: {
          balance: {
            increment: balanceImpact,
          },
        },
      });
    }

    // Link shipment guide
    if (input.shipmentGuideId) {
      try {
        await tx.shipmentGuide.updateMany({
          where: {
            id: input.shipmentGuideId,
            tenantId: input.tenantId,
            saleId: null,
          },
          data: { saleId: sale.id },
        });
      } catch {
        // guide table may not exist
      }
    }

    const salePayments = await tx.lightweightPayment.findMany({
      where: { saleId: sale.id },
      select: { id: true },
    });
    const actor = { tenantId: input.tenantId, userId: input.createdByUserId ?? "system" };
    await postSaleJournal(tx, actor, sale.id);
    try { await postCogsJournal(tx, actor, sale.id); } catch { /* COGS mappings not configured */ }
    if (treasury) await integrateSale(tx, treasury, sale.id, salePayments.map((p) => p.id));
    await tx.auditLog.create({ data: {
      tenantId: input.tenantId, userId: input.createdByUserId, action: "pos.sale_created",
      entityType: "SaleRequest", entityId: requestKey ?? sale.id,
      metadata: { saleId: sale.id, requestFingerprint, cashReceived: paymentResolution.cashReceived.toFixed(2), change: paymentResolution.change.toFixed(2), paidAmount: paidAmount.toFixed(2) },
    } });
    return sale;
  });
}

export async function cancelSale(tenantId: string, saleId: string, actorUserId?: string, reason?: string) {
  await requireTenantOperationalAccess(tenantId);
  const prisma = getPrismaClient();

  const treasury = await prepareTreasuryIntegration(tenantId, actorUserId);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "LightweightSale" WHERE "id"=${saleId} AND "tenantId"=${tenantId} FOR UPDATE`;
    const sale = await tx.lightweightSale.findFirst({
      where: {
        id: saleId,
        tenantId,
      },
      include: {
        items: {
          include: {
            product: {
              include: { comboItems: { include: { componentProduct: true } } },
            },
          },
        },
        payments: true,
      },
    });

    if (!sale) {
      throw new Error("Venta no encontrada.");
    }

    if (sale.status === "canceled") {
      throw new Error("La venta ya esta cancelada.");
    }

    await assertNoBlockingSriDocument(tenantId, sale.id, tx);
    if (treasury) await cancelTreasurySource(tx, treasury, "SALE", sale.id);
    else await createSaleRefundObligation(tx, { tenantId, userId: actorUserId ?? "system" }, sale.id);
    const paidAmount = await settledDocumentAmount(tx, tenantId, "SALE", sale.id, sale.payments);
    const balanceImpact = sale.total.sub(paidAmount);

    await reverseSaleInventory(tx, sale, {
      tenantId, actorUserId: actorUserId ?? "system", sourceType: "SALE_CANCEL", sourceId: sale.id,
    });

    if (sale.customerId && balanceImpact.greaterThan(0)) {
      await tx.lightweightCustomer.update({
        where: { id: sale.customerId },
        data: {
          balance: {
            decrement: balanceImpact,
          },
        },
      });
    }

    const journalEntry = await tx.accountingJournalEntry.findFirst({
      where: { tenantId, sourceType: "SALE", sourceId: sale.id, status: "POSTED" },
      select: { id: true },
    });
    if (journalEntry) {
      await reverseJournalEntry(tenantId, journalEntry.id, actorUserId ?? "system", new Date(), tx);
    }

    return tx.lightweightSale.update({
      where: { id: sale.id },
      data: {
        status: "canceled",
        canceledAt: new Date(),
        cancelReason: reason ?? null,
        canceledByUserId: actorUserId ?? null,
      },
      include: {
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });
  });
}

export async function addSalePayment(input: AddSalePaymentInput) {
  await requireTenantOperationalAccess(input.tenantId);
  const paymentAmount = salePaymentMoney(input.amount, "El abono");
  assertSalePaymentMethod(input.method);
  if (input.method === "credit" || input.method === "check") throw new Error("El abono requiere un cobro efectivo; gestione crédito o cheques desde la cartera.");
  const requestKey = saleRequestKey(input.requestKey);
  const referenceNumber = paymentText(input.referenceNumber, "La referencia");
  const voucherNumber = paymentText(input.voucherNumber, "El comprobante");
  const batchNumber = paymentText(input.batchNumber, "El lote");
  const requestFingerprint = saleRequestFingerprint({ ...input, createdByUserId: undefined });
  const cashReceived = input.cashReceived === undefined ? (input.method === "cash" ? paymentAmount : new Prisma.Decimal(0)) : salePaymentMoney(input.cashReceived, "El efectivo recibido", true);
  if ((input.method === "cash" && cashReceived.lt(paymentAmount)) || (input.method !== "cash" && cashReceived.gt(0))) throw new Error("El efectivo recibido no corresponde al método o importe del abono.");

  const prisma = getPrismaClient();

  const treasury = await prepareTreasuryIntegration(input.tenantId, input.createdByUserId, input.treasuryAccountId);
  return prisma.$transaction(async (tx) => {
    if (requestKey) await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${input.tenantId}), hashtext(${`pos-payment:${requestKey}`}))::text`;
    await tx.$queryRaw`SELECT "id" FROM "LightweightSale" WHERE "id"=${input.saleId} AND "tenantId"=${input.tenantId} FOR UPDATE`;
    const sale = await tx.lightweightSale.findFirst({
      where: {
        id: input.saleId,
        tenantId: input.tenantId,
      },
      include: {
        payments: true,
      },
    });

    if (!sale) {
      throw new Error("Venta no encontrada.");
    }

    if (requestKey) {
      const previous = await tx.auditLog.findFirst({ where: { tenantId: input.tenantId, action: "pos.sale_payment_added", entityType: "SalePaymentRequest", entityId: requestKey } });
      if (previous) {
        const metadata = previous.metadata as Prisma.JsonObject;
        if (metadata.requestFingerprint !== requestFingerprint || metadata.saleId !== sale.id) throw new Error("La clave de abono ya se utilizó con otros datos.");
        const replay = await tx.lightweightSale.findFirst({ where: { id: sale.id, tenantId: input.tenantId }, include: { customer: true, items: { include: { product: true } }, payments: true } });
        if (!replay) throw new Error("Venta registrada no disponible.");
        return replay;
      }
    }
    if (sale.status === "canceled") {
      throw new Error("No se puede abonar una venta cancelada.");
    }

    const paidAmount = await settledDocumentAmount(tx, input.tenantId, "SALE", sale.id, sale.payments);
    const pending = sale.total.sub(paidAmount);

    if (pending.lessThanOrEqualTo(0)) {
      throw new Error("La venta ya esta pagada.");
    }

    if (paymentAmount.gt(pending)) throw new Error("El abono supera el saldo pendiente; registre un anticipo separado si corresponde.");
    if (referenceNumber && input.method !== "cash" && sale.payments.some((payment) => payment.method === input.method && payment.referenceNumber === referenceNumber && !payment.reversedAt)) throw new Error("La referencia de cobro ya está registrada en esta venta.");
    const nextPaid = paidAmount.add(paymentAmount);
    const paymentStatus = resolvePaymentStatus(sale.total, nextPaid);
    const status = resolveSaleStatus(paymentStatus);

    const newPayment = await tx.lightweightPayment.create({
      data: {
        saleId: sale.id,
        method: input.method,
        amount: paymentAmount,
        treasuryAccountId: input.treasuryAccountId,
        referenceNumber, voucherNumber, batchNumber,
      },
    });

    if (sale.customerId) {
      await tx.lightweightCustomer.update({
        where: { id: sale.customerId },
        data: {
          balance: {
            decrement: paymentAmount,
          },
        },
      });
    }

    const updated = await tx.lightweightSale.update({
      where: { id: sale.id },
      data: {
        paymentStatus,
        status,
      },
      include: {
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });
    if (treasury) await integrateSale(tx, treasury, updated.id, [newPayment.id]);
    await tx.auditLog.create({ data: {
      tenantId: input.tenantId, userId: input.createdByUserId, action: "pos.sale_payment_added",
      entityType: "SalePaymentRequest", entityId: requestKey ?? newPayment.id,
      metadata: { saleId: sale.id, paymentId: newPayment.id, requestFingerprint, cashReceived: cashReceived.toFixed(2), change: input.method === "cash" ? cashReceived.minus(paymentAmount).toFixed(2) : "0.00", referenceNumber: referenceNumber ?? null, voucherNumber: voucherNumber ?? null },
    } });
    return updated;
  });
}

export async function getCustomerDetail(tenantId: string, customerId: string) {
  const prisma = getPrismaClient();

  const customer = await prisma.lightweightCustomer.findFirst({
    where: { id: customerId, tenantId },
  });

  if (!customer) return null;

  const [aggregate, recentSales] = await Promise.all([
    prisma.lightweightSale.aggregate({
      where: { tenantId, customerId, status: { not: "canceled" } },
      _sum: { total: true },
      _count: { id: true },
    }),
    prisma.lightweightSale.findMany({
      where: { tenantId, customerId },
      include: {
        items: { include: { product: true } },
        payments: true,
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ]);

  const activeSales = recentSales.filter((s) => s.status !== "canceled");
  const lastSaleAt = activeSales[0]?.createdAt ?? null;

  return {
    customer,
    summary: {
      totalSales: aggregate._count.id,
      totalPurchased: aggregate._sum.total ?? new Prisma.Decimal(0),
      pendingBalance: customer.balance,
      lastSaleAt,
    },
    recentSales,
  };
}

export async function getBasicReports(tenantId: string) {
  const prisma = getPrismaClient();
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const [
    products,
    productCount,
    customerCount,
    saleCount,
    sales,
    monthSales,
    pendingCustomers,
    topItems,
  ] = await Promise.all([
    prisma.lightweightProduct.findMany({
      where: { tenantId },
      orderBy: { stock: "asc" },
    }),
    prisma.lightweightProduct.count({ where: { tenantId } }),
    prisma.lightweightCustomer.count({ where: { tenantId } }),
    prisma.lightweightSale.count({
      where: { tenantId, status: { not: "canceled" } },
    }),
    prisma.lightweightSale.findMany({
      where: {
        tenantId,
        status: { not: "canceled" },
        createdAt: { gte: startOfDay },
      },
      include: { payments: true },
    }),
    prisma.lightweightSale.findMany({
      where: {
        tenantId,
        status: { not: "canceled" },
        createdAt: { gte: startOfMonth },
      },
      include: { payments: true },
    }),
    prisma.lightweightCustomer.findMany({
      where: {
        tenantId,
        balance: { gt: 0 },
      },
      orderBy: { balance: "desc" },
      take: 10,
    }),
    prisma.lightweightSaleItem.findMany({
      where: {
        sale: {
          tenantId,
          status: { not: "canceled" },
          createdAt: { gte: startOfMonth },
        },
      },
      include: {
        product: true,
      },
      take: 200,
    }),
  ]);

  const sumSales = (rows: typeof sales) =>
    rows.reduce((sum, sale) => sum.add(sale.total), new Prisma.Decimal(0));
  const sumPaid = async (rows: typeof sales) => (await Promise.all(rows.map((sale) => settledDocumentAmount(prisma, tenantId, "SALE", sale.id, sale.payments)))).reduce((sum, paid) => sum.plus(paid), new Prisma.Decimal(0));

  const monthTotal = sumSales(monthSales);
  const monthPaid = await sumPaid(monthSales);
  const paymentsByMethod = monthSales.reduce<Record<string, Prisma.Decimal>>(
    (accumulator, sale) => {
      for (const payment of sale.payments) {
        if (payment.method === "credit" || payment.reversedAt) continue;
        accumulator[payment.method] = (
          accumulator[payment.method] ?? new Prisma.Decimal(0)
        ).add(payment.amount);
      }

      return accumulator;
    },
    {},
  );
  const topProductsMap = new Map<
    string,
    { name: string; quantity: number; total: Prisma.Decimal }
  >();

  for (const item of topItems) {
    const current = topProductsMap.get(item.productId) ?? {
      name: item.product.name,
      quantity: 0,
      total: new Prisma.Decimal(0),
    };
    current.quantity += item.quantity;
    current.total = current.total.add(item.total);
    topProductsMap.set(item.productId, current);
  }

  return {
    salesToday: sumSales(sales),
    salesMonth: monthTotal,
    collectedMonth: monthPaid,
    pendingMonth: monthTotal.sub(monthPaid),
    paymentsByMethod,
    topProducts: [...topProductsMap.values()]
      .sort((first, second) => second.quantity - first.quantity)
      .slice(0, 5),
    pendingCustomers,
    lowStockProducts: products.filter(
      (product) =>
        product.stock > 0 &&
        product.minStock !== null &&
        product.stock <= product.minStock,
    ),
    outOfStockProducts: products.filter((product) => product.stock <= 0),
    counts: {
      products: productCount,
      customers: customerCount,
      receipts: saleCount,
    },
  };
}

export async function listStockMovements(
  tenantId: string,
  input: {
    productId?: string;
    type?: "sale" | "adjustment";
    take?: number;
  } = {},
) {
  const prisma = getPrismaClient();

  return prisma.lightweightStockMovement.findMany({
    where: {
      tenantId,
      ...(input.productId ? { productId: input.productId } : {}),
      ...(input.type ? { type: input.type } : {}),
    },
    include: {
      product: true,
    },
    orderBy: { createdAt: "desc" },
    take: clampTake(input.take),
  });
}

export async function getBasicUsageCounts(tenantId: string) {
  const prisma = getPrismaClient();
  const [products, customers, receipts] = await Promise.all([
    prisma.lightweightProduct.count({ where: { tenantId } }),
    prisma.lightweightCustomer.count({ where: { tenantId } }),
    prisma.lightweightSale.count({
      where: {
        tenantId,
        status: { not: "canceled" },
      },
    }),
  ]);

  return { products, customers, receipts };
}

export async function getDailyCashSummary(tenantId: string) {
  const prisma = getPrismaClient();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [salesToday, paymentsToday, canceledSales] = await Promise.all([
    prisma.lightweightSale.findMany({
      where: {
        tenantId,
        createdAt: { gte: startOfDay },
        status: { not: "canceled" },
      },
      include: { payments: true, customer: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.lightweightPayment.findMany({
      where: {
        reversedAt: null,
        method: { notIn: ["credit", "advance"] },
        createdAt: { gte: startOfDay },
        sale: {
          tenantId,
          status: { not: "canceled" },
        },
      },
      include: {
        sale: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.lightweightSale.count({
      where: {
        tenantId,
        createdAt: { gte: startOfDay },
        status: "canceled",
      },
    }),
  ]);

  const byMethod = paymentsToday.reduce<Record<string, Prisma.Decimal>>(
    (accumulator, payment) => {
      accumulator[payment.method] = (
        accumulator[payment.method] ?? new Prisma.Decimal(0)
      ).add(payment.amount);

      return accumulator;
    },
    {},
  );
  const totalSales = salesToday.reduce(
    (sum, sale) => sum.add(sale.total),
    new Prisma.Decimal(0),
  );
  const totalCollected = paymentsToday.reduce(
    (sum, payment) => sum.add(payment.amount),
    new Prisma.Decimal(0),
  );

  return {
    salesToday,
    paymentsToday,
    canceledSales,
    totalSales,
    totalCollected,
    creditGenerated: (await Promise.all(salesToday.map(async (sale) => Prisma.Decimal.max(0, sale.total.minus(await settledDocumentAmount(prisma, tenantId, "SALE", sale.id, sale.payments)))))).reduce((sum, value) => sum.plus(value), new Prisma.Decimal(0)),
    byMethod,
    estimatedNet: totalCollected,
  };
}
