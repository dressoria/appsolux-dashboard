import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Catálogo comercial definitivo de Facturom.
// Mantener sincronizado con lib/core/plans.ts.
const UNLIMITED_PLAN_LIMIT = Number.MAX_SAFE_INTEGER;

const plans = Object.values({
  free: {
    key: "free",
    name: "Básico",
    description: "Todo lo necesario para facturar y controlar un pequeño negocio.",
    limits: {
      products: UNLIMITED_PLAN_LIMIT,
      customers: UNLIMITED_PLAN_LIMIT,
      receipts: UNLIMITED_PLAN_LIMIT,
      openOrders: UNLIMITED_PLAN_LIMIT,
      activeCredits: UNLIMITED_PLAN_LIMIT,
      users: 1,
      warehouses: 1,
      issuePoints: 1,
    },
    features: {
      basic_pos: true,
      basic_products: true,
      basic_customers: true,
      basic_sales: true,
      basic_credit: true,
      dedicated_erp: false,
      sri: true,
      advanced_reports: false,
      automations: false,
    },
  },
  trial: {
    key: "trial",
    name: "Negocio",
    description: "Acceso al plan Negocio durante 7 días de prueba.",
    limits: {
      products: UNLIMITED_PLAN_LIMIT,
      customers: UNLIMITED_PLAN_LIMIT,
      receipts: UNLIMITED_PLAN_LIMIT,
      openOrders: UNLIMITED_PLAN_LIMIT,
      activeCredits: UNLIMITED_PLAN_LIMIT,
      users: 5,
      warehouses: 3,
      issuePoints: 3,
    },
    features: {
      basic_pos: true,
      basic_products: true,
      basic_customers: true,
      basic_sales: true,
      basic_credit: true,
      dedicated_erp: false,
      sri: true,
      advanced_reports: true,
      automations: false,
    },
  },
  pro: {
    key: "pro",
    name: "Negocio",
    description: "Compras, inventario avanzado, cartera y reportes avanzados.",
    limits: {
      products: UNLIMITED_PLAN_LIMIT,
      customers: UNLIMITED_PLAN_LIMIT,
      receipts: UNLIMITED_PLAN_LIMIT,
      openOrders: UNLIMITED_PLAN_LIMIT,
      activeCredits: UNLIMITED_PLAN_LIMIT,
      users: 5,
      warehouses: 3,
      issuePoints: 3,
    },
    features: {
      basic_pos: true,
      basic_products: true,
      basic_customers: true,
      basic_sales: true,
      basic_credit: true,
      dedicated_erp: true,
      sri: true,
      advanced_reports: true,
      automations: true,
    },
  },
  enterprise: {
    key: "enterprise",
    name: "Empresarial",
    description: "Gestión avanzada para equipos y operaciones más grandes.",
    limits: {
      products: UNLIMITED_PLAN_LIMIT,
      customers: UNLIMITED_PLAN_LIMIT,
      receipts: UNLIMITED_PLAN_LIMIT,
      openOrders: UNLIMITED_PLAN_LIMIT,
      activeCredits: UNLIMITED_PLAN_LIMIT,
      users: 20,
      warehouses: 20,
      issuePoints: 20,
    },
    features: {
      basic_pos: true,
      basic_products: true,
      basic_customers: true,
      basic_sales: true,
      basic_credit: true,
      dedicated_erp: true,
      sri: true,
      advanced_reports: true,
      automations: true,
    },
  },
});

async function main() {
  const columns = await prisma.$queryRaw`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'TenantSubscription'
      AND column_name = 'legacyCapacity'
  `;

  if (columns.length !== 1) {
    throw new Error(
      "Ejecuta primero la migración de capacidades comerciales."
    );
  }

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { key: plan.key },
      create: {
        ...plan,
        isActive: true,
      },
      update: {
        name: plan.name,
        description: plan.description,
        limits: plan.limits,
        features: plan.features,
        isActive: true,
      },
    });

    console.log(`Ensured plan: ${plan.key}`);
  }
}

main()
  .catch((error) => {
    console.error("Failed to ensure plans:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
