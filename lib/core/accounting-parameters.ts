import "@/lib/security/server-only";
import { getPrismaClient } from "@/lib/db/prisma";
import type { AccountingAccountMappingKey } from "@prisma/client";

async function validateMappingAccounts(
  tenantId: string,
  ids: string[],
) {
  const prisma = getPrismaClient();
  const unique = [...new Set(ids)];

  if (!unique.length) return;

  const count = await prisma.accountingAccount.count({
    where: {
      id: { in: unique },
      tenantId,
      active: true,
      allowsPosting: true,
      isGroup: false,
      plan: { tenantId, status: "ACTIVE" },
    },
  });

  if (count !== unique.length) {
    throw new Error("Existen cuentas contables inválidas o de otra empresa.");
  }
}

export async function getMappings(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.accountingAccountMapping.findMany({
    where: { tenantId },
    include: { account: { select: { id: true, code: true, name: true } } },
    orderBy: { key: "asc" },
  });
}

export async function getMappingByKey(
  tenantId: string,
  key: AccountingAccountMappingKey,
) {
  const prisma = getPrismaClient();
  return prisma.accountingAccountMapping.findUnique({
    where: { tenantId_key: { tenantId, key } },
    include: { account: { select: { id: true, code: true, name: true } } },
  });
}

export async function upsertMapping(
  tenantId: string,
  key: AccountingAccountMappingKey,
  accountId: string,
) {
  const prisma = getPrismaClient();
  await validateMappingAccounts(tenantId, [accountId]);
  return prisma.accountingAccountMapping.upsert({
    where: { tenantId_key: { tenantId, key } },
    create: { tenantId, key, accountId },
    update: { accountId },
  });
}

export async function upsertMappings(
  tenantId: string,
  mappings: Array<{ key: AccountingAccountMappingKey; accountId: string }>,
) {
  const prisma = getPrismaClient();
  if (!mappings.length || mappings.length > 100 ||
      !mappings.every(m => m && typeof m.key === "string" &&
        typeof m.accountId === "string" && m.accountId)) {
    throw new Error("Parámetros contables inválidos.");
  }
  const validKeys = new Set(Object.values(MAPPING_KEY_TABS).flat());
  if (mappings.some(m => !validKeys.has(m.key))) {
    throw new Error("Clave de parámetro contable inválida.");
  }
  await validateMappingAccounts(tenantId, mappings.map(m => m.accountId));
  return prisma.$transaction(
    mappings.map((m) =>
      prisma.accountingAccountMapping.upsert({
        where: { tenantId_key: { tenantId, key: m.key } },
        create: { tenantId, key: m.key, accountId: m.accountId },
        update: { accountId: m.accountId },
      }),
    ),
  );
}

export async function deleteMapping(
  tenantId: string,
  key: AccountingAccountMappingKey,
) {
  const prisma = getPrismaClient();
  return prisma.accountingAccountMapping.delete({
    where: { tenantId_key: { tenantId, key } },
  });
}

export async function getTaxWithholdingMappings(tenantId: string) {
  const prisma = getPrismaClient();
  return prisma.taxWithholdingAccountMapping.findMany({
    where: { tenantId },
    include: {
      withholdingCode: { select: { id: true, code: true, description: true, taxType: true } },
      assetAccount: { select: { id: true, code: true, name: true } },
      liabilityAccount: { select: { id: true, code: true, name: true } },
      expenseAccount: { select: { id: true, code: true, name: true } },
    },
  });
}

export async function upsertTaxWithholdingMapping(
  tenantId: string,
  withholdingCodeId: string,
  data: {
    assetAccountId?: string | null;
    liabilityAccountId?: string | null;
    expenseAccountId?: string | null;
  },
) {
  const prisma = getPrismaClient();
  await validateMappingAccounts(
    tenantId,
    [data.assetAccountId, data.liabilityAccountId, data.expenseAccountId]
      .filter((id): id is string => Boolean(id))
  );
  return prisma.taxWithholdingAccountMapping.upsert({
    where: {
      tenantId_withholdingCodeId: { tenantId, withholdingCodeId },
    },
    create: {
      tenantId,
      withholdingCodeId,
      assetAccountId: data.assetAccountId ?? null,
      liabilityAccountId: data.liabilityAccountId ?? null,
      expenseAccountId: data.expenseAccountId ?? null,
    },
    update: {
      assetAccountId: data.assetAccountId ?? null,
      liabilityAccountId: data.liabilityAccountId ?? null,
      expenseAccountId: data.expenseAccountId ?? null,
    },
  });
}

export type TabSection = {
  label: string;
  keys: AccountingAccountMappingKey[];
};

export const MAPPING_KEY_TABS: Record<string, AccountingAccountMappingKey[]> = {
  General: [
    "TRANSITORY_CLEARING",
  ],
  Cartera: [
    "CUSTOMER_RECEIVABLE_LOCAL",
    "CUSTOMER_RECEIVABLE_FOREIGN",
    "CUSTOMER_ADVANCE_LOCAL",
    "CUSTOMER_ADVANCE_FOREIGN",
    "IMPORTED_CUSTOMER_OBLIGATION",
    "SUPPLIER_PAYABLE_LOCAL",
    "SUPPLIER_PAYABLE_FOREIGN",
    "SUPPLIER_ADVANCE_LOCAL",
    "SUPPLIER_ADVANCE_FOREIGN",
    "IMPORTED_SUPPLIER_OBLIGATION",
  ],
  Inventario: [
    "INVENTORY_TAXABLE",
    "COGS_TAXABLE",
    "INVENTORY_ZERO",
    "INVENTORY_NON_OBJECT",
    "INVENTORY_EXEMPT",
    "COGS_ZERO",
    "COGS_NON_OBJECT",
    "COGS_EXEMPT",
    "SALES_TAXABLE",
    "SALES_ZERO",
    "SALES_NON_OBJECT",
    "SALES_EXEMPT",
    "SALES_EXPORT",
    "SALES_CREDIT_NOTE_DISCOUNT_TAXABLE",
    "SALES_CREDIT_NOTE_DISCOUNT_ZERO",
    "SALES_CREDIT_NOTE_DISCOUNT_NON_OBJECT",
    "SALES_CREDIT_NOTE_DISCOUNT_EXEMPT",
    "SALES_CREDIT_NOTE_RETURN_TAXABLE",
    "SALES_CREDIT_NOTE_RETURN_ZERO",
    "SALES_CREDIT_NOTE_RETURN_NON_OBJECT",
    "SALES_CREDIT_NOTE_RETURN_EXEMPT",
    "PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE",
    "PURCHASE_CREDIT_NOTE_DISCOUNT_ZERO",
    "PURCHASE_CREDIT_NOTE_DISCOUNT_NON_OBJECT",
    "PURCHASE_CREDIT_NOTE_DISCOUNT_EXEMPT",
    "PURCHASE_CREDIT_NOTE_RETURN_TAXABLE",
    "PURCHASE_CREDIT_NOTE_RETURN_ZERO",
    "PURCHASE_CREDIT_NOTE_RETURN_NON_OBJECT",
    "PURCHASE_CREDIT_NOTE_RETURN_EXEMPT",
    "UNSUPPORTED_MERCHANDISE",
    "PHYSICAL_COUNT_ADJUSTMENT",
    "PENDING_INVOICE_MERCHANDISE",
  ],
  Impuestos: [
    "ASSUMED_WITHHOLDING_LIABILITY",
    "ASSUMED_WITHHOLDING_EXPENSE",
    "VAT_OUTPUT",
    "VAT_INPUT",
    "VAT_COST_EXPENSE",
  ],
  "Cuentas y cierre": [
    "CLOSING_ACCUMULATED_RESULTS",
    "CLOSING_PROFIT_LOSS",
    "CLOSING_CURRENT_RESULT",
    "TREASURY_CASH_DIFFERENCE_GAIN",
    "TREASURY_CASH_DIFFERENCE_LOSS",
    "TREASURY_BANK_FEES",
    "TREASURY_OTHER_INCOME",
    "TREASURY_OTHER_EXPENSE",
  ],
  Tarjetas: [
    "CARD_CLEARING",
  ],
};

export const MAPPING_KEY_SECTIONS: Record<string, TabSection[]> = {
  General: [
    { label: "Cuentas transitorias", keys: ["TRANSITORY_CLEARING"] },
  ],
  Cartera: [
    {
      label: "Clientes",
      keys: [
        "CUSTOMER_RECEIVABLE_LOCAL",
        "CUSTOMER_RECEIVABLE_FOREIGN",
        "CUSTOMER_ADVANCE_LOCAL",
        "CUSTOMER_ADVANCE_FOREIGN",
        "IMPORTED_CUSTOMER_OBLIGATION",
      ],
    },
    {
      label: "Proveedores",
      keys: [
        "SUPPLIER_PAYABLE_LOCAL",
        "SUPPLIER_PAYABLE_FOREIGN",
        "SUPPLIER_ADVANCE_LOCAL",
        "SUPPLIER_ADVANCE_FOREIGN",
        "IMPORTED_SUPPLIER_OBLIGATION",
      ],
    },
  ],
  Inventario: [
    {
      label: "Compras y costos",
      keys: [
        "INVENTORY_TAXABLE",
        "COGS_TAXABLE",
        "INVENTORY_ZERO",
        "INVENTORY_NON_OBJECT",
        "INVENTORY_EXEMPT",
        "COGS_ZERO",
        "COGS_NON_OBJECT",
        "COGS_EXEMPT",
      ],
    },
    {
      label: "Ventas",
      keys: [
        "SALES_TAXABLE",
        "SALES_ZERO",
        "SALES_NON_OBJECT",
        "SALES_EXEMPT",
        "SALES_EXPORT",
      ],
    },
    {
      label: "NC por descuento en ventas",
      keys: [
        "SALES_CREDIT_NOTE_DISCOUNT_TAXABLE",
        "SALES_CREDIT_NOTE_DISCOUNT_ZERO",
        "SALES_CREDIT_NOTE_DISCOUNT_NON_OBJECT",
        "SALES_CREDIT_NOTE_DISCOUNT_EXEMPT",
      ],
    },
    {
      label: "NC por devolución en ventas",
      keys: [
        "SALES_CREDIT_NOTE_RETURN_TAXABLE",
        "SALES_CREDIT_NOTE_RETURN_ZERO",
        "SALES_CREDIT_NOTE_RETURN_NON_OBJECT",
        "SALES_CREDIT_NOTE_RETURN_EXEMPT",
      ],
    },
    {
      label: "NC de compras (descuento y devolución)",
      keys: [
        "PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE",
        "PURCHASE_CREDIT_NOTE_DISCOUNT_ZERO",
        "PURCHASE_CREDIT_NOTE_DISCOUNT_NON_OBJECT",
        "PURCHASE_CREDIT_NOTE_DISCOUNT_EXEMPT",
        "PURCHASE_CREDIT_NOTE_RETURN_TAXABLE",
        "PURCHASE_CREDIT_NOTE_RETURN_ZERO",
        "PURCHASE_CREDIT_NOTE_RETURN_NON_OBJECT",
        "PURCHASE_CREDIT_NOTE_RETURN_EXEMPT",
      ],
    },
    {
      label: "Ajustes de inventario",
      keys: [
        "UNSUPPORTED_MERCHANDISE",
        "PHYSICAL_COUNT_ADJUSTMENT",
        "PENDING_INVOICE_MERCHANDISE",
      ],
    },
  ],
  Impuestos: [
    {
      label: "Retenciones asumidas",
      keys: ["ASSUMED_WITHHOLDING_LIABILITY", "ASSUMED_WITHHOLDING_EXPENSE"],
    },
    {
      label: "IVA",
      keys: ["VAT_OUTPUT", "VAT_INPUT", "VAT_COST_EXPENSE"],
    },
  ],
  "Cuentas y cierre": [
    {
      label: "Cierre contable",
      keys: [
        "CLOSING_ACCUMULATED_RESULTS",
        "CLOSING_PROFIT_LOSS",
        "CLOSING_CURRENT_RESULT",
      ],
    },
    {
      label: "Tesorería",
      keys: [
        "TREASURY_CASH_DIFFERENCE_GAIN",
        "TREASURY_CASH_DIFFERENCE_LOSS",
        "TREASURY_BANK_FEES",
        "TREASURY_OTHER_INCOME",
        "TREASURY_OTHER_EXPENSE",
      ],
    },
  ],
  Tarjetas: [
    { label: "Tarjeta de crédito", keys: ["CARD_CLEARING"] },
  ],
};

export const MAPPING_KEY_LABELS: Record<AccountingAccountMappingKey, string> = {
  TRANSITORY_CLEARING: "Cuentas transitorias por liquidar",
  ASSUMED_WITHHOLDING_LIABILITY: "Retenciones asumidas – Pasivo",
  ASSUMED_WITHHOLDING_EXPENSE: "Retenciones asumidas – Gasto",
  CUSTOMER_RECEIVABLE_LOCAL: "Clientes nacionales",
  CUSTOMER_RECEIVABLE_FOREIGN: "Clientes internacionales",
  CUSTOMER_ADVANCE_LOCAL: "Anticipos de clientes nacionales",
  CUSTOMER_ADVANCE_FOREIGN: "Anticipos de clientes internacionales",
  IMPORTED_CUSTOMER_OBLIGATION: "Importar obligaciones de clientes",
  SUPPLIER_PAYABLE_LOCAL: "Proveedores nacionales",
  SUPPLIER_PAYABLE_FOREIGN: "Proveedores internacionales",
  SUPPLIER_ADVANCE_LOCAL: "Anticipos a proveedores nacionales",
  SUPPLIER_ADVANCE_FOREIGN: "Anticipos a proveedores internacionales",
  IMPORTED_SUPPLIER_OBLIGATION: "Importar obligaciones de proveedores",
  INVENTORY_TAXABLE: "Inventario con IVA diferente de 0%",
  INVENTORY_ZERO: "Inventario con IVA 0%",
  INVENTORY_NON_OBJECT: "Inventario no objeto de IVA",
  INVENTORY_EXEMPT: "Inventario exento de IVA",
  COGS_TAXABLE: "Costo de venta con IVA diferente de 0%",
  COGS_ZERO: "Costo de venta con IVA 0%",
  COGS_NON_OBJECT: "Costo de venta no objeto de IVA",
  COGS_EXEMPT: "Costo de venta exento de IVA",
  SALES_TAXABLE: "Ventas con IVA diferente de 0%",
  SALES_ZERO: "Ventas con IVA 0%",
  SALES_NON_OBJECT: "Ventas no objeto de IVA",
  SALES_EXEMPT: "Ventas exentas de IVA",
  SALES_EXPORT: "Ventas al exterior",
  SALES_CREDIT_NOTE_DISCOUNT_TAXABLE: "IVA diferente de 0%",
  SALES_CREDIT_NOTE_DISCOUNT_ZERO: "IVA 0%",
  SALES_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "No objeto de IVA",
  SALES_CREDIT_NOTE_DISCOUNT_EXEMPT: "Exento de IVA",
  SALES_CREDIT_NOTE_RETURN_TAXABLE: "IVA diferente de 0%",
  SALES_CREDIT_NOTE_RETURN_ZERO: "IVA 0%",
  SALES_CREDIT_NOTE_RETURN_NON_OBJECT: "No objeto de IVA",
  SALES_CREDIT_NOTE_RETURN_EXEMPT: "Exento de IVA",
  PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE: "Descuento – IVA diferente de 0%",
  PURCHASE_CREDIT_NOTE_DISCOUNT_ZERO: "Descuento – IVA 0%",
  PURCHASE_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "Descuento – no objeto de IVA",
  PURCHASE_CREDIT_NOTE_DISCOUNT_EXEMPT: "Descuento – exento de IVA",
  PURCHASE_CREDIT_NOTE_RETURN_TAXABLE: "Devolución – IVA diferente de 0%",
  PURCHASE_CREDIT_NOTE_RETURN_ZERO: "Devolución – IVA 0%",
  PURCHASE_CREDIT_NOTE_RETURN_NON_OBJECT: "Devolución – no objeto de IVA",
  PURCHASE_CREDIT_NOTE_RETURN_EXEMPT: "Devolución – exento de IVA",
  UNSUPPORTED_MERCHANDISE: "Mercadería sin sustento",
  PHYSICAL_COUNT_ADJUSTMENT: "Toma física / mercadería sin sustento ≠ 0",
  PENDING_INVOICE_MERCHANDISE: "Mercadería pendiente de facturar",
  VAT_OUTPUT: "IVA en ventas",
  VAT_INPUT: "IVA en compras",
  VAT_COST_EXPENSE: "IVA en costos y gastos",
  CLOSING_ACCUMULATED_RESULTS: "Resultados integrales acumulados",
  CLOSING_PROFIT_LOSS: "Pérdida o ganancia del ejercicio",
  CLOSING_CURRENT_RESULT: "Resultado integral del ejercicio en patrimonio",
  CARD_CLEARING: "Tarjeta de crédito",
  TREASURY_CASH_DIFFERENCE_GAIN: "Sobrantes verificados de caja",
  TREASURY_CASH_DIFFERENCE_LOSS: "Faltantes verificados de caja",
  TREASURY_BANK_FEES: "Comisiones bancarias",
  TREASURY_OTHER_INCOME: "Otros ingresos de tesorería",
  TREASURY_OTHER_EXPENSE: "Otros egresos de tesorería",
};

export const NATURE_VALIDATION: Record<string, string[]> = {
  "1": ["ASSET"],
  "2": ["LIABILITY"],
  "3": ["EQUITY"],
  "4": ["INCOME"],
  "5": ["COST_EXPENSE"],
};

export const NATURE_LABELS: Record<string, string> = {
  ASSET: "Activo",
  LIABILITY: "Pasivo",
  EQUITY: "Patrimonio",
  INCOME: "Ingreso",
  COST_EXPENSE: "Costos y gastos",
};

export function getExpectedNature(key: AccountingAccountMappingKey): string | null {
  const natureMap: Partial<Record<AccountingAccountMappingKey, string>> = {
    TRANSITORY_CLEARING: "ASSET",
    CUSTOMER_RECEIVABLE_LOCAL: "ASSET",
    CUSTOMER_RECEIVABLE_FOREIGN: "ASSET",
    CUSTOMER_ADVANCE_LOCAL: "LIABILITY",
    CUSTOMER_ADVANCE_FOREIGN: "LIABILITY",
    IMPORTED_CUSTOMER_OBLIGATION: "ASSET",
    SUPPLIER_PAYABLE_LOCAL: "LIABILITY",
    SUPPLIER_PAYABLE_FOREIGN: "LIABILITY",
    SUPPLIER_ADVANCE_LOCAL: "ASSET",
    SUPPLIER_ADVANCE_FOREIGN: "ASSET",
    IMPORTED_SUPPLIER_OBLIGATION: "LIABILITY",
    INVENTORY_TAXABLE: "ASSET",
    INVENTORY_ZERO: "ASSET",
    INVENTORY_NON_OBJECT: "ASSET",
    INVENTORY_EXEMPT: "ASSET",
    COGS_TAXABLE: "COST_EXPENSE",
    COGS_ZERO: "COST_EXPENSE",
    COGS_NON_OBJECT: "COST_EXPENSE",
    COGS_EXEMPT: "COST_EXPENSE",
    SALES_TAXABLE: "INCOME",
    SALES_ZERO: "INCOME",
    SALES_NON_OBJECT: "INCOME",
    SALES_EXEMPT: "INCOME",
    SALES_EXPORT: "INCOME",
    SALES_CREDIT_NOTE_DISCOUNT_TAXABLE: "INCOME",
    SALES_CREDIT_NOTE_DISCOUNT_ZERO: "INCOME",
    SALES_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "INCOME",
    SALES_CREDIT_NOTE_DISCOUNT_EXEMPT: "INCOME",
    SALES_CREDIT_NOTE_RETURN_TAXABLE: "INCOME",
    SALES_CREDIT_NOTE_RETURN_ZERO: "INCOME",
    SALES_CREDIT_NOTE_RETURN_NON_OBJECT: "INCOME",
    SALES_CREDIT_NOTE_RETURN_EXEMPT: "INCOME",
    PURCHASE_CREDIT_NOTE_DISCOUNT_TAXABLE: "ASSET",
    PURCHASE_CREDIT_NOTE_DISCOUNT_ZERO: "ASSET",
    PURCHASE_CREDIT_NOTE_DISCOUNT_NON_OBJECT: "ASSET",
    PURCHASE_CREDIT_NOTE_DISCOUNT_EXEMPT: "ASSET",
    PURCHASE_CREDIT_NOTE_RETURN_TAXABLE: "ASSET",
    PURCHASE_CREDIT_NOTE_RETURN_ZERO: "ASSET",
    PURCHASE_CREDIT_NOTE_RETURN_NON_OBJECT: "ASSET",
    PURCHASE_CREDIT_NOTE_RETURN_EXEMPT: "ASSET",
    UNSUPPORTED_MERCHANDISE: "EQUITY",
    PHYSICAL_COUNT_ADJUSTMENT: "EQUITY",
    ASSUMED_WITHHOLDING_LIABILITY: "LIABILITY",
    ASSUMED_WITHHOLDING_EXPENSE: "COST_EXPENSE",
    VAT_OUTPUT: "LIABILITY",
    VAT_INPUT: "ASSET",
    VAT_COST_EXPENSE: "ASSET",
    CLOSING_ACCUMULATED_RESULTS: "EQUITY",
    CLOSING_PROFIT_LOSS: "COST_EXPENSE",
    CLOSING_CURRENT_RESULT: "EQUITY",
    CARD_CLEARING: "ASSET",
    TREASURY_CASH_DIFFERENCE_GAIN: "INCOME",
    TREASURY_CASH_DIFFERENCE_LOSS: "COST_EXPENSE",
    TREASURY_BANK_FEES: "COST_EXPENSE",
    TREASURY_OTHER_INCOME: "INCOME",
    TREASURY_OTHER_EXPENSE: "COST_EXPENSE",
  };
  return natureMap[key] ?? null;
}
