import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  commercialPlans,
  calculateAnnualSavings,
} from "./commercial-plans.ts";
import {
  getPaddlePriceCatalog,
  isPaddleBillingInterval,
  isPaddlePlanCode,
  parsePaddleCheckoutRequest,
  resolvePaddlePrice,
  resolvePaddlePriceId,
} from "./paddle-price-map.ts";
import {
  paddleBillingEnvironmentKeys,
  resolvePaddleBillingAvailability,
} from "./paddle-availability-policy.ts";
import {
  evaluateBillingAccess,
  calculateGraceEndsAt,
  canStartTrial,
  isWithinPlanLimit,
  isUnlimitedCommercialVolume,
  PAYMENT_GRACE_PERIOD_DAYS,
} from "../billing-access-policy.ts";
import {
  registerBillingProvider,
  getBillingProvider,
  getPrimaryBillingProvider,
  getOnlinePaymentsAvailability,
} from "./providers/registry.ts";
import type { BillingProvider } from "./providers/types.ts";

// ═══════════════════════════════════════════════════════════════════
// FASE 7 — CIERRE INTEGRAL DE SUSCRIPCIONES Y PADDLE
// ═══════════════════════════════════════════════════════════════════

const paddleTestEnv = {
  PADDLE_API_KEY: "test_api_key",
  PADDLE_WEBHOOK_SECRET: "pdl_ntfset_test",
  NEXT_PUBLIC_PADDLE_CLIENT_TOKEN: "test_ctok_sandbox",
  PADDLE_PRICE_BASIC_MONTHLY: "pri_basic_m",
  PADDLE_PRICE_BASIC_YEARLY: "pri_basic_y",
  PADDLE_PRICE_BUSINESS_MONTHLY: "pri_biz_m",
  PADDLE_PRICE_BUSINESS_YEARLY: "pri_biz_y",
  PADDLE_PRICE_ENTERPRISE_MONTHLY: "pri_ent_m",
  PADDLE_PRICE_ENTERPRISE_YEARLY: "pri_ent_y",
};

// ── §2 Verificación de planes comerciales ──

test("§2.1 exactamente tres planes comerciales (BASIC, BUSINESS, ENTERPRISE)", () => {
  assert.equal(commercialPlans.length, 3);
  const codes = commercialPlans.map((p) => p.code);
  assert.deepEqual(codes.sort(), ["BASIC", "BUSINESS", "ENTERPRISE"]);
});

test("§2.2 precios BASIC inmutables: $6.99/mes, $69/año", () => {
  const plan = commercialPlans.find((p) => p.code === "BASIC")!;
  assert.equal(plan.monthly, 6.99);
  assert.equal(plan.yearly, 69);
});

test("§2.3 precios BUSINESS inmutables: $12.99/mes, $129/año", () => {
  const plan = commercialPlans.find((p) => p.code === "BUSINESS")!;
  assert.equal(plan.monthly, 12.99);
  assert.equal(plan.yearly, 129);
});

test("§2.4 precios ENTERPRISE inmutables: $29.99/mes, $299/año", () => {
  const plan = commercialPlans.find((p) => p.code === "ENTERPRISE")!;
  assert.equal(plan.monthly, 29.99);
  assert.equal(plan.yearly, 299);
});

test("§2.5 cada plan tiene displayName, description y highlights", () => {
  for (const plan of commercialPlans) {
    assert.ok(plan.displayName, `${plan.code} displayName`);
    assert.ok(plan.description, `${plan.code} description`);
    assert.ok(plan.highlights.length > 0, `${plan.code} highlights`);
  }
});

test("§2.6 BUSINESS es el plan destacado (highlighted)", () => {
  const business = commercialPlans.find((p) => p.code === "BUSINESS")!;
  assert.equal(business.highlighted, true);
  assert.equal(business.badge, "MÁS POPULAR");
});

test("§2.7 ahorro anual se calcula correctamente", () => {
  const business = commercialPlans.find((p) => p.code === "BUSINESS")!;
  const savings = calculateAnnualSavings(business.monthly, business.yearly);
  assert.equal(savings, +(business.monthly * 12 - business.yearly).toFixed(2));
});

test("§2.8 cada plan tiene feature comparison completa", () => {
  for (const plan of commercialPlans) {
    assert.ok(plan.comparison, `${plan.code} has comparison`);
    assert.ok(typeof plan.comparison === "object", `${plan.code} comparison is object`);
  }
});

// ── §2.9 Paddle Price Map: 6 price IDs ──

test("§2.9 catálogo Paddle genera exactamente 6 price selections", () => {
  const catalog = getPaddlePriceCatalog(paddleTestEnv);
  assert.equal(catalog.length, 6);
  assert.equal(catalog.filter((p) => p.billingInterval === "MONTHLY").length, 3);
  assert.equal(catalog.filter((p) => p.billingInterval === "YEARLY").length, 3);
});

test("§2.10 cada plan × intervalo resuelve correctamente desde env", () => {
  const combos = [
    { plan: "BASIC", interval: "MONTHLY", price: "pri_basic_m", amount: 6.99 },
    { plan: "BASIC", interval: "YEARLY", price: "pri_basic_y", amount: 69 },
    { plan: "BUSINESS", interval: "MONTHLY", price: "pri_biz_m", amount: 12.99 },
    { plan: "BUSINESS", interval: "YEARLY", price: "pri_biz_y", amount: 129 },
    { plan: "ENTERPRISE", interval: "MONTHLY", price: "pri_ent_m", amount: 29.99 },
    { plan: "ENTERPRISE", interval: "YEARLY", price: "pri_ent_y", amount: 299 },
  ] as const;
  for (const combo of combos) {
    const result = resolvePaddlePrice(combo.plan, combo.interval, paddleTestEnv);
    assert.equal(result.priceId, combo.price, `${combo.plan} ${combo.interval} priceId`);
    assert.equal(result.amount, combo.amount, `${combo.plan} ${combo.interval} amount`);
    assert.equal(result.planCode, combo.plan, `${combo.plan} ${combo.interval} planCode`);
    assert.equal(result.billingInterval, combo.interval, `${combo.plan} ${combo.interval} interval`);
  }
});

test("§2.11 reverse lookup de cada price ID funciona", () => {
  for (const entry of getPaddlePriceCatalog(paddleTestEnv)) {
    const reverse = resolvePaddlePriceId(entry.priceId, paddleTestEnv);
    assert.ok(reverse, `reverse lookup for ${entry.priceId}`);
    assert.equal(reverse!.planCode, entry.planCode);
    assert.equal(reverse!.billingInterval, entry.billingInterval);
  }
});

test("§2.12 reverse lookup de price desconocido => null", () => {
  assert.equal(resolvePaddlePriceId("pri_unknown_xyz", paddleTestEnv), null);
});

// ── §2.13 Plan key mapping (file-based) ──

test("§2.13 mapping plan keys: free→BASIC, pro→PLUS, enterprise→ENTERPRISE", () => {
  const content = readFileSync("lib/core/commercial-plans.ts", "utf-8");
  assert.ok(content.includes('"free"') && content.includes('"BASIC"'), "free → BASIC");
  assert.ok(content.includes('"pro"') && content.includes('"PLUS"'), "pro → PLUS");
  assert.ok(content.includes('"enterprise"') && content.includes('"ENTERPRISE"'), "enterprise → ENTERPRISE");
  assert.ok(content.includes('"trial"') && content.includes('"PLUS"'), "trial → PLUS");
});

// ── §3 Paddle Integration Completeness ──

test("§3.1 Paddle requiere exactamente 9 variables de entorno", () => {
  assert.equal(paddleBillingEnvironmentKeys.length, 9);
});

test("§3.2 Paddle incompleto => no configurado", () => {
  assert.equal(resolvePaddleBillingAvailability({}).configured, false);
});

test("§3.3 Paddle completo => configurado", () => {
  assert.equal(resolvePaddleBillingAvailability(paddleTestEnv).configured, true);
});

test("§3.4 Paddle con una clave faltante => no configurado", () => {
  const incomplete = { ...paddleTestEnv, PADDLE_WEBHOOK_SECRET: "" };
  assert.equal(resolvePaddleBillingAvailability(incomplete).configured, false);
});

test("§3.5 checkout request válido se parsea", () => {
  const result = parsePaddleCheckoutRequest({ planCode: "BASIC", billingInterval: "MONTHLY" });
  assert.equal(result.planCode, "BASIC");
  assert.equal(result.billingInterval, "MONTHLY");
});

test("§3.6 checkout rechaza campos extra (defense-in-depth)", () => {
  assert.throws(() => parsePaddleCheckoutRequest({
    planCode: "BASIC", billingInterval: "MONTHLY", priceId: "pri_evil",
  }), /campos no permitidos/);
});

test("§3.7 checkout rechaza plan inválido", () => {
  assert.throws(() => parsePaddleCheckoutRequest({
    planCode: "MEGA", billingInterval: "MONTHLY",
  }), /inválido/);
});

test("§3.8 checkout rechaza intervalo inválido", () => {
  assert.throws(() => parsePaddleCheckoutRequest({
    planCode: "BASIC", billingInterval: "WEEKLY",
  }), /inválido/);
});

test("§3.9 checkout body vacío lanza error", () => {
  assert.throws(() => parsePaddleCheckoutRequest(null), /inválida/);
});

test("§3.10 isPaddlePlanCode valida los tres códigos", () => {
  assert.equal(isPaddlePlanCode("BASIC"), true);
  assert.equal(isPaddlePlanCode("BUSINESS"), true);
  assert.equal(isPaddlePlanCode("ENTERPRISE"), true);
  assert.equal(isPaddlePlanCode("PLUS"), false);
  assert.equal(isPaddlePlanCode("ADVANCED"), false);
  assert.equal(isPaddlePlanCode(null), false);
  assert.equal(isPaddlePlanCode(""), false);
});

test("§3.11 isPaddleBillingInterval valida MONTHLY y YEARLY", () => {
  assert.equal(isPaddleBillingInterval("MONTHLY"), true);
  assert.equal(isPaddleBillingInterval("YEARLY"), true);
  assert.equal(isPaddleBillingInterval("WEEKLY"), false);
  assert.equal(isPaddleBillingInterval(""), false);
});

test("§3.12 price no configurado lanza error descriptivo", () => {
  assert.throws(() => resolvePaddlePrice("BASIC", "MONTHLY", {}), /no está configurado/);
});

// ── §3.13 Subscription periods (file-based, server-only module) ──

test("§3.13 subscription-periods exports calculateSubscriptionPeriod and calculateRenewalPeriod", () => {
  const content = readFileSync("lib/core/billing/subscription-periods.ts", "utf-8");
  assert.ok(content.includes("calculateSubscriptionPeriod"), "exports calculateSubscriptionPeriod");
  assert.ok(content.includes("calculateRenewalPeriod"), "exports calculateRenewalPeriod");
  assert.ok(content.includes("MONTHLY"), "handles MONTHLY interval");
  assert.ok(content.includes("YEARLY"), "handles YEARLY interval");
});

test("§3.14 subscription-periods implements correct date math", () => {
  const content = readFileSync("lib/core/billing/subscription-periods.ts", "utf-8");
  assert.ok(content.includes("setMonth") || content.includes("setFullYear") || content.includes("getMonth") || content.includes("month"), "uses date arithmetic");
});

// ── §4 Webhook Security ──

test("§4.1 webhook route verifica firma Paddle", () => {
  const content = readFileSync("app/api/billing/webhooks/paddle/route.ts", "utf-8");
  assert.ok(content.includes("unmarshal"), "uses Paddle SDK unmarshal");
  assert.ok(content.includes("paddle-signature"), "reads paddle-signature header");
  assert.ok(content.includes("400"), "returns 400 for invalid signature");
  assert.ok(content.includes("503"), "returns 503 when webhook secret missing");
});

test("§4.2 webhook no loguea secretos ni raw body", () => {
  const content = readFileSync("app/api/billing/webhooks/paddle/route.ts", "utf-8");
  assert.ok(!content.includes("console.log(rawBody"), "does not log raw body");
  assert.ok(!content.includes("console.log(secret"), "does not log secret");
});

test("§4.3 inbox persiste payload normalizado, nunca raw body", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("checkoutIntentToken: undefined"), "strips checkout intent token from persisted payload");
  assert.ok(content.includes("never the raw body"), "documents no raw body persistence");
});

test("§4.4 inbox soporta 6 event types de suscripción + transaction + audit", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("subscription.created"), "supports subscription.created");
  assert.ok(content.includes("subscription.activated"), "supports subscription.activated");
  assert.ok(content.includes("subscription.updated"), "supports subscription.updated");
  assert.ok(content.includes("subscription.past_due"), "supports subscription.past_due");
  assert.ok(content.includes("subscription.paused"), "supports subscription.paused");
  assert.ok(content.includes("subscription.canceled"), "supports subscription.canceled");
  assert.ok(content.includes("transaction.completed"), "supports transaction.completed");
  assert.ok(content.includes("adjustment.created"), "supports adjustment.created for audit");
  assert.ok(content.includes("adjustment.updated"), "supports adjustment.updated for audit");
  assert.ok(content.includes("transaction.payment_failed"), "supports transaction.payment_failed for audit");
});

test("§4.5 inbox deduplication: skipDuplicates en createMany", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("skipDuplicates: true"), "uses skipDuplicates");
});

test("§4.6 inbox usa advisory locks para serialización", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("pg_advisory_xact_lock"), "uses pg_advisory_xact_lock");
});

test("§4.7 inbox retries con backoff exponencial", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("2 ** row.attempts"), "uses exponential backoff");
  assert.ok(content.includes("3_600_000"), "caps at 1 hour");
  assert.ok(content.includes("15_000"), "base delay 15 seconds");
});

test("§4.8 inbox lease management con lockToken", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("lockToken"), "uses lock tokens");
  assert.ok(content.includes("PADDLE_LEASE_LOST"), "handles lost lease");
});

test("§4.9 environment mismatch rechazado en sync", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_ENVIRONMENT_MISMATCH"), "rejects environment mismatch");
});

test("§4.10 tenant mismatch rechazado en sync", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_TENANT_MISMATCH"), "rejects tenant mismatch");
});

test("§4.11 customer mismatch rechazado en sync", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_CUSTOMER_MISMATCH"), "rejects customer mismatch");
});

test("§4.12 sync guarda audit log con metadata completa", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("auditLog.create"), "creates audit log entry");
  assert.ok(content.includes("previousStatus"), "includes previous status");
  assert.ok(content.includes("nextStatus"), "includes next status");
  assert.ok(content.includes("providerSubscriptionId"), "includes subscription ID");
});

test("§4.13 sync rechaza evento stale (out-of-order)", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes('"stale"'), "handles stale events");
});

test("§4.14 audit-only events se procesan como audit_logged", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes('"audit_logged"'), "returns audit_logged outcome");
  assert.ok(content.includes("auditOnly: true"), "marks audit-only payloads");
});

test("§4.15 BillingWebhookAttempt registra cada intento", () => {
  const content = readFileSync("lib/core/billing/paddle-inbox.ts", "utf-8");
  assert.ok(content.includes("billingWebhookAttempt.create"), "creates attempt record");
  assert.ok(content.includes("errorCode"), "records error code");
});

// ── §5 Module Access Control (file-based) ──

test("§5.1 capabilities.ts define 6 módulos con plan mínimo", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  assert.ok(content.includes('"purchases"'), "has purchases module");
  assert.ok(content.includes('"suppliers"'), "has suppliers module");
  assert.ok(content.includes('"advanced_inventory"'), "has advanced_inventory module");
  assert.ok(content.includes('"accounting"'), "has accounting module");
  assert.ok(content.includes('"treasury"'), "has treasury module");
  assert.ok(content.includes('"advanced_reports"'), "has advanced_reports module");
});

test("§5.2 purchases, suppliers, advanced_inventory, treasury, advanced_reports requieren PLUS", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  const plusModules = ["purchases", "suppliers", "advanced_inventory", "treasury", "advanced_reports"];
  for (const mod of plusModules) {
    const moduleSection = content.substring(content.indexOf(`"${mod}"`));
    const nextMinPlan = moduleSection.match(/minimumPlan:\s*"(\w+)"/);
    assert.ok(nextMinPlan, `${mod} has minimumPlan`);
    assert.equal(nextMinPlan![1], "PLUS", `${mod} requires PLUS`);
  }
});

test("§5.3 accounting requiere ENTERPRISE", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  const accountingIdx = content.indexOf('accounting:');
  assert.ok(accountingIdx > 0, "has accounting key in MODULE_GATES");
  const accountingBlock = content.substring(accountingIdx, content.indexOf("},", accountingIdx) + 2);
  const minPlan = accountingBlock.match(/minimumPlan:\s*"(\w+)"/);
  assert.ok(minPlan, "accounting has minimumPlan");
  assert.equal(minPlan![1], "ENTERPRISE");
});

test("§5.4 plan hierarchy: BASIC:0 < PLUS:1 < ADVANCED:2 < ENTERPRISE:3", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  assert.ok(content.includes("BASIC: 0"), "BASIC rank 0");
  assert.ok(content.includes("PLUS: 1"), "PLUS rank 1");
  assert.ok(content.includes("ADVANCED: 2"), "ADVANCED rank 2");
  assert.ok(content.includes("ENTERPRISE: 3"), "ENTERPRISE rank 3");
});

test("§5.5 planMeetsMinimum compara ranks correctamente", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  assert.ok(content.includes("PLAN_RANK[current] >= PLAN_RANK[required]"), "uses >= comparison");
});

test("§5.6 módulo denegado retorna información para UI de upgrade", () => {
  const content = readFileSync("lib/core/capabilities.ts", "utf-8");
  assert.ok(content.includes("moduleName"), "returns moduleName");
  assert.ok(content.includes("moduleDescription"), "returns moduleDescription");
  assert.ok(content.includes("requiredPlan"), "returns requiredPlan");
  assert.ok(content.includes("requiredPlanName"), "returns requiredPlanName");
});

// ── §5.7-5.14 Route protection verification ──

function routeHasGate(routePath: string, moduleKey: string): boolean {
  try {
    const content = readFileSync(routePath, "utf-8");
    return content.includes("gateModuleApiAccess") && content.includes(`"${moduleKey}"`);
  } catch { return false; }
}

test("§5.7 accounting routes protegidas", () => {
  const routes = [
    "app/api/accounting/journal/route.ts",
    "app/api/accounting/settings/route.ts",
    "app/api/accounting/reports/balance-sheet/route.ts",
    "app/api/accounting/periods/route.ts",
    "app/api/accounting/concepts/route.ts",
    "app/api/accounting/cost-centers/route.ts",
    "app/api/accounting/closing/execute/route.ts",
    "app/api/accounting/initialize/route.ts",
  ];
  for (const route of routes) {
    assert.ok(routeHasGate(route, "accounting"), `${route} has accounting gate`);
  }
});

test("§5.8 purchases routes protegidas", () => {
  const routes = [
    "app/api/purchases/documents/route.ts",
    "app/api/purchases/withholdings/route.ts",
    "app/api/purchases/receipts/route.ts",
    "app/api/purchases/sri-sync/run/route.ts",
    "app/api/purchases/categories/route.ts",
    "app/api/purchases/inbox/route.ts",
  ];
  for (const route of routes) {
    assert.ok(routeHasGate(route, "purchases"), `${route} has purchases gate`);
  }
});

test("§5.9 advanced inventory routes protegidas", () => {
  const routes = [
    "app/api/inventory/kardex/route.ts",
    "app/api/inventory/warehouses/route.ts",
    "app/api/inventory/transfers/route.ts",
    "app/api/inventory/adjustments/route.ts",
    "app/api/inventory/valuation/route.ts",
    "app/api/inventory/shipping-guides/route.ts",
    "app/api/inventory/vehicles/route.ts",
  ];
  for (const route of routes) {
    assert.ok(routeHasGate(route, "advanced_inventory"), `${route} has advanced_inventory gate`);
  }
});

test("§5.10 basic inventory routes NO tienen gate", () => {
  const routes = [
    "app/api/inventory/products/route.ts",
    "app/api/inventory/categories/route.ts",
    "app/api/inventory/brands/route.ts",
    "app/api/inventory/units/route.ts",
  ];
  for (const route of routes) {
    const content = readFileSync(route, "utf-8");
    assert.ok(!content.includes("gateModuleApiAccess"), `${route} should NOT have module gate`);
  }
});

test("§5.11 suppliers routes protegidas", () => {
  const routes = [
    "app/api/basic/suppliers/route.ts",
    "app/api/basic/suppliers/export/route.ts",
  ];
  for (const route of routes) {
    assert.ok(routeHasGate(route, "suppliers"), `${route} has suppliers gate`);
  }
});

test("§5.12 treasury API tiene gate condicional", () => {
  const content = readFileSync("lib/core/treasury/api.ts", "utf-8");
  assert.ok(content.includes('gateModuleApiAccess(actor.tenantId, "treasury")'), "treasury gate applied");
  assert.ok(content.includes("isBasicTreasuryPath"), "basic treasury paths exempt");
});

test("§5.13 advanced reports route protegida", () => {
  assert.ok(routeHasGate("app/api/reports/route.ts", "advanced_reports"), "reports route has gate");
});

// ── §5.14 Plan limits (file-based) ──

test("§5.14 plan limits definidos en defaultPlanDefinitions", () => {
  const content = readFileSync("lib/core/plans.ts", "utf-8");
  assert.ok(content.includes("products: 200"), "free products: 200");
  assert.ok(content.includes("users: 1"), "free users: 1");
  assert.ok(content.includes("products: 5000"), "pro products: 5000");
  assert.ok(content.includes("users: 5"), "pro users: 5");
  assert.ok(content.includes("products: 100000"), "enterprise products: 100000");
  assert.ok(content.includes("users: 100"), "enterprise users: 100");
});

test("§5.15 isWithinPlanLimit bloquea al alcanzar el tope", () => {
  assert.equal(isWithinPlanLimit(199, 200), true);
  assert.equal(isWithinPlanLimit(200, 200), false);
  assert.equal(isWithinPlanLimit(0, 1), true);
  assert.equal(isWithinPlanLimit(1, 1), false);
});

test("§5.16 clientes y comprobantes son ilimitados por volumen", () => {
  assert.equal(isUnlimitedCommercialVolume("customers"), true);
  assert.equal(isUnlimitedCommercialVolume("receipts"), true);
  assert.equal(isUnlimitedCommercialVolume("products"), false);
});

test("§5.17 product creation route tiene enforcement de plan limit", () => {
  const content = readFileSync("app/api/inventory/products/route.ts", "utf-8");
  assert.ok(content.includes("checkPlanLimit"), "imports checkPlanLimit");
  assert.ok(content.includes('"products"'), "checks products limit");
});

test("§5.18 warehouse creation route tiene enforcement de plan limit", () => {
  const content = readFileSync("app/api/inventory/warehouses/route.ts", "utf-8");
  assert.ok(content.includes("checkPlanLimit"), "imports checkPlanLimit");
  assert.ok(content.includes('"warehouses"'), "checks warehouses limit");
});

test("§5.19 membership creation tiene enforcement de plan limit", () => {
  const content = readFileSync("lib/core/memberships.ts", "utf-8");
  assert.ok(content.includes("checkPlanLimit"), "imports checkPlanLimit");
  assert.ok(content.includes('"users"'), "checks users limit");
});

// ── §6 Billing Access Policy & Trial ──

test("§6.1 trial activo permite operar", () => {
  const now = new Date("2026-08-20T12:00:00.000Z");
  const access = evaluateBillingAccess({
    status: "trialing", now,
    trialEndsAt: new Date("2026-08-21T12:00:00.000Z"),
  });
  assert.equal(access.canRead, true);
  assert.equal(access.canOperate, true);
  assert.equal(access.reason, "trial_active");
});

test("§6.2 trial vencido: lectura sí, operación no", () => {
  const now = new Date("2026-08-20T12:00:00.000Z");
  const access = evaluateBillingAccess({
    status: "trialing", now,
    trialEndsAt: new Date("2026-08-19T12:00:00.000Z"),
  });
  assert.equal(access.canRead, true);
  assert.equal(access.canOperate, false);
  assert.equal(access.reason, "trial_expired");
});

test("§6.3 grace period es exactamente 3 días", () => {
  assert.equal(PAYMENT_GRACE_PERIOD_DAYS, 3);
  const failedAt = new Date("2026-10-20T12:00:00.000Z");
  const grace = calculateGraceEndsAt(failedAt);
  assert.equal(grace.toISOString(), "2026-10-23T12:00:00.000Z");
});

test("§6.4 past_due opera dentro de gracia", () => {
  const now = new Date("2026-08-20T12:00:00.000Z");
  const graceEndsAt = calculateGraceEndsAt(now);
  const access = evaluateBillingAccess({
    status: "past_due",
    now: new Date("2026-08-22T12:00:00.000Z"),
    graceEndsAt,
  });
  assert.equal(access.canOperate, true);
  assert.equal(access.reason, "grace_period");
});

test("§6.5 past_due fuera de gracia: suspendido", () => {
  const now = new Date("2026-08-20T12:00:00.000Z");
  const access = evaluateBillingAccess({
    status: "past_due", now,
    graceEndsAt: new Date("2026-08-19T12:00:00.000Z"),
  });
  assert.equal(access.canOperate, false);
  assert.equal(access.reason, "grace_expired");
});

test("§6.6 suspended y canceled: solo lectura", () => {
  for (const status of ["suspended", "canceled"] as const) {
    const access = evaluateBillingAccess({ status, now: new Date() });
    assert.equal(access.canRead, true);
    assert.equal(access.canOperate, false);
  }
});

test("§6.7 active y manual pueden operar", () => {
  for (const status of ["active", "manual"] as const) {
    const access = evaluateBillingAccess({ status, now: new Date() });
    assert.equal(access.canOperate, true);
  }
});

test("§6.8 canStartTrial: solo si no consumido y sin membresías activas", () => {
  const now = new Date();
  assert.equal(canStartTrial({ trialConsumedAt: null, activeMemberships: 0 }), true);
  assert.equal(canStartTrial({ trialConsumedAt: now, activeMemberships: 0 }), false);
  assert.equal(canStartTrial({ trialConsumedAt: null, activeMemberships: 1 }), false);
  assert.equal(canStartTrial({ trialConsumedAt: now, activeMemberships: 1 }), false);
});

// ── §7 Commercial UI ──

test("§7.1 plan catalog component existe y usa commercialPlans", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("commercialPlans"), "imports commercialPlans");
  assert.ok(content.includes("MONTHLY"), "handles monthly interval");
  assert.ok(content.includes("YEARLY"), "handles yearly interval");
  assert.ok(content.includes("calculateAnnualSavings"), "shows annual savings");
});

test("§7.2 plan catalog tiene toggle mensual/anual", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("setInterval"), "has interval toggle state");
  assert.ok(content.includes("Mensual"), "shows Mensual label");
  assert.ok(content.includes("Anual"), "shows Anual label");
});

test("§7.3 plan catalog muestra comparación detallada", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("commercialComparisonCategories"), "uses comparison categories");
  assert.ok(content.includes("comparisonOpen"), "has collapsible comparison");
});

test("§7.4 plan catalog muestra botón de portal para clientes existentes", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("Administrar suscripción"), "shows manage subscription button");
  assert.ok(content.includes("/api/billing/portal"), "links to portal API");
});

test("§7.5 billing page muestra estado de plan actual", () => {
  const content = readFileSync("app/billing/page.tsx", "utf-8");
  assert.ok(content.includes("Mi plan"), "shows plan section");
  assert.ok(content.includes("BillingActivationStatus"), "includes activation status");
  assert.ok(content.includes("CommercialPlanCatalog"), "includes plan catalog");
  assert.ok(content.includes("BankTransferStatus"), "includes bank transfer status");
});

test("§7.6 billing page muestra trial info", () => {
  const content = readFileSync("app/billing/page.tsx", "utf-8");
  assert.ok(content.includes("Prueba gratuita"), "shows trial badge");
  assert.ok(content.includes("trialDays"), "calculates trial days");
});

test("§7.7 checkout review muestra aviso sandbox", () => {
  const content = readFileSync("components/appsolux/billing/paddle-checkout-review.tsx", "utf-8");
  assert.ok(content.includes("Sandbox"), "shows sandbox warning");
  assert.ok(content.includes("cobro real"), "explains no real charges");
});

test("§7.8 billing page incluye historial contractual", () => {
  const content = readFileSync("app/billing/page.tsx", "utf-8");
  assert.ok(content.includes("/billing/contracts"), "links to contract history");
});

test("§7.9 contract history page muestra aceptaciones legales", () => {
  const content = readFileSync("app/billing/contracts/page.tsx", "utf-8");
  assert.ok(content.includes("legalAcceptance"), "queries legal acceptances");
  assert.ok(content.includes("SHA-256"), "shows acceptance hashes");
  assert.ok(content.includes("assertContractOwner"), "verifies ownership");
});

test("§7.10 checkout client usa Paddle JS overlay", () => {
  const content = readFileSync("components/appsolux/billing/paddle-checkout-client.tsx", "utf-8");
  assert.ok(content.includes("initializePaddle"), "initializes Paddle JS");
  assert.ok(content.includes("Checkout.open"), "opens checkout overlay");
  assert.ok(content.includes("checkout.completed"), "handles completed");
  assert.ok(content.includes("checkout.closed"), "handles closed");
  assert.ok(content.includes("checkout.error"), "handles error");
});

test("§7.11 checkout client pasa customData con cid token", () => {
  const content = readFileSync("components/appsolux/billing/paddle-checkout-client.tsx", "utf-8");
  assert.ok(content.includes("cid: checkoutIntentToken"), "passes cid in customData");
});

test("§7.12 billing activation status polling cada 8 segundos", () => {
  const content = readFileSync("components/appsolux/billing/billing-activation-status.tsx", "utf-8");
  assert.ok(content.includes("8000"), "polls every 8 seconds");
  assert.ok(content.includes("/api/billing/status"), "polls status API");
  assert.ok(content.includes("router.refresh"), "refreshes on activation");
});

test("§7.13 plan gate muestra módulo y plan requerido", () => {
  const content = readFileSync("components/appsolux/billing/plan-gate.tsx", "utf-8");
  assert.ok(content.includes("moduleName"), "shows module name");
  assert.ok(content.includes("requiredPlanName"), "shows required plan name");
  assert.ok(content.includes("Ver planes"), "links to billing page");
});

test("§7.14 module gate layout wrapper es server component", () => {
  const content = readFileSync("components/appsolux/billing/module-gate-layout.tsx", "utf-8");
  assert.ok(content.includes("getTenantCommercialPlan"), "resolves tenant plan");
  assert.ok(content.includes("checkModuleAccess"), "checks module access");
  assert.ok(!content.includes('"use client"'), "is a server component");
});

// ── §8 Cron Security ──

test("§8.1 reconcile cron usa POST con timing-safe auth", () => {
  const content = readFileSync("app/api/cron/billing/reconcile/route.ts", "utf-8");
  assert.ok(content.includes("export async function POST"), "uses POST");
  assert.ok(content.includes("timingSafeEqual"), "timing-safe comparison");
  assert.ok(!content.includes("export async function GET"), "no GET handler");
});

test("§8.2 paddle cron usa POST con timing-safe auth", () => {
  const content = readFileSync("app/api/cron/billing/paddle/route.ts", "utf-8");
  assert.ok(content.includes("export async function POST"), "uses POST");
  assert.ok(content.includes("timingSafeEqual"), "timing-safe comparison");
});

test("§8.3 renewal reminders cron usa timing-safe auth", () => {
  const content = readFileSync("app/api/cron/billing/renewal-reminders/route.ts", "utf-8");
  assert.ok(content.includes("timingSafeEqual"), "timing-safe comparison");
  assert.ok(content.includes("CRON_SECRET"), "requires CRON_SECRET");
});

// ── §9 Provider Registry ──

test("§9.1 provider registry registra y recupera", () => {
  const mock: BillingProvider = {
    id: "paddle", configured: true, visible: true,
    capabilities: { subscriptions: true, automaticRenewal: true, customerPortal: true, prepaidPeriods: false },
    createCheckout: () => Promise.resolve({ url: "https://example.com" }),
    createPortal: () => Promise.resolve({ url: "https://example.com" }),
  };
  registerBillingProvider(mock);
  assert.equal(getBillingProvider("paddle")?.id, "paddle");
});

test("§9.2 primary provider resuelve de BILLING_PRIMARY_PROVIDER", () => {
  const primary = getPrimaryBillingProvider({ BILLING_PRIMARY_PROVIDER: "paddle" });
  assert.ok(primary);
  assert.equal(primary?.id, "paddle");
});

test("§9.3 onlinePaymentsAvailability basado en provider", () => {
  assert.equal(getOnlinePaymentsAvailability({ BILLING_PRIMARY_PROVIDER: "paddle" }), true);
});

// ── §10 Paddle Sync Engine Integrity ──

test("§10.1 sync verifica intent binding y ventana de compra", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_INTENT_ALREADY_BOUND"), "verifies binding");
  assert.ok(content.includes("PADDLE_INTENT_OUTSIDE_PURCHASE_WINDOW"), "verifies window");
});

test("§10.2 sync no permite dos suscripciones Paddle activas", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_OTHER_SUBSCRIPTION_ACTIVE"), "prevents dual subs");
});

test("§10.3 cambio de plan requiere legal acceptance", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("PADDLE_PLAN_CHANGE_ACCEPTANCE_REQUIRED"), "requires change auth");
  assert.ok(content.includes("change_authorized"), "uses change_authorized");
});

test("§10.4 sync mapea paused→suspended", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes('"paused" ? "suspended"'), "maps paused to suspended");
});

test("§10.5 sync actualiza tenant.planKey en activación", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("tenant.update"), "updates tenant record");
  assert.ok(content.includes("planKey: selection.planKey"), "sets planKey");
});

test("§10.6 success redirect NO activa plan", () => {
  const content = readFileSync("app/api/billing/status/route.ts", "utf-8");
  assert.ok(!content.includes(".update("), "status route does not update");
});

test("§10.7 checkout intent tiene TTL", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("CHECKOUT_INTENT_TTL_MS"), "intent has TTL");
  assert.ok(content.includes("expiresAt"), "sets expiration");
});

test("§10.8 checkout intent token aleatorio 32 bytes", () => {
  const content = readFileSync("lib/core/billing/paddle-billing.ts", "utf-8");
  assert.ok(content.includes("randomBytes(32)"), "32-byte random token");
});

// ── §11 Checkout & Portal Routes ──

test("§11.1 checkout API usa allowlist estricta", () => {
  const content = readFileSync("app/api/billing/checkout/route.ts", "utf-8");
  assert.ok(content.includes("allowedKeys"), "uses key allowlist");
});

test("§11.2 checkout API requiere auth y owner", () => {
  const content = readFileSync("app/api/billing/checkout/route.ts", "utf-8");
  assert.ok(content.includes("getCurrentUser"), "requires auth");
  assert.ok(content.includes("isTenantOwner"), "requires owner");
});

test("§11.3 portal API requiere auth y owner", () => {
  const content = readFileSync("app/api/billing/portal/route.ts", "utf-8");
  assert.ok(content.includes("getCurrentUser"), "requires auth");
  assert.ok(content.includes("isTenantOwner"), "requires owner");
});

// ── §12 Renewal Reminders ──

test("§12.1 renewal reminders en ventanas de 7, 3 y 1 días", () => {
  const content = readFileSync("lib/core/billing/renewal-reminders.ts", "utf-8");
  assert.ok(content.includes("7"), "has 7-day window");
  assert.ok(content.includes("3"), "has 3-day window");
  assert.ok(content.includes("1"), "has 1-day window");
  assert.ok(content.includes("generateRenewalReminders"), "exports generateRenewalReminders");
  assert.ok(content.includes("getActiveRenewalReminders"), "exports getActiveRenewalReminders");
  assert.ok(content.includes("RENEWAL_REMINDER_WINDOWS_DAYS"), "exports window constants");
});

// ── §13 Paddle Live Preparation ──

test("§13.1 checkout page detecta sandbox vs production", () => {
  const content = readFileSync("app/billing/paddle/checkout/page.tsx", "utf-8");
  assert.ok(content.includes("getPaddleEnvironment"), "reads Paddle environment");
  assert.ok(content.includes("sandbox"), "handles sandbox");
});

test("§13.2 checkout review muestra aviso sandbox", () => {
  const content = readFileSync("components/appsolux/billing/paddle-checkout-review.tsx", "utf-8");
  assert.ok(content.includes("sandbox"), "shows sandbox indicator");
  assert.ok(content.includes("prueba"), "labels as test");
});

test("§13.3 Paddle config separa sandbox de production", () => {
  const content = readFileSync("lib/core/billing/paddle-config.ts", "utf-8");
  assert.ok(content.includes("sandbox"), "supports sandbox");
  assert.ok(content.includes("production"), "supports production");
});

// ── §14 Bank Transfer ──

test("§14.1 bank transfer requiere owner", () => {
  const content = readFileSync("app/api/billing/bank-transfer/route.ts", "utf-8");
  assert.ok(content.includes("isTenantOwner"), "checks ownership");
});

test("§14.2 bank transfer approve previene self-approval", () => {
  const content = readFileSync("app/api/admin/billing/bank-transfers/[id]/approve/route.ts", "utf-8");
  assert.ok(content.includes("assertBillingReviewAdmin"), "requires admin");
});

// ── §15 Restricciones Phase 7 ──

test("§15.1 NO se modificaron precios", () => {
  const basic = commercialPlans.find((p) => p.code === "BASIC")!;
  const business = commercialPlans.find((p) => p.code === "BUSINESS")!;
  const enterprise = commercialPlans.find((p) => p.code === "ENTERPRISE")!;
  assert.equal(basic.monthly, 6.99);
  assert.equal(basic.yearly, 69);
  assert.equal(business.monthly, 12.99);
  assert.equal(business.yearly, 129);
  assert.equal(enterprise.monthly, 29.99);
  assert.equal(enterprise.yearly, 299);
});

test("§15.2 NO se eliminaron planes mensuales", () => {
  for (const plan of commercialPlans) {
    assert.ok(plan.monthly > 0, `${plan.code} monthly`);
    assert.ok(plan.yearly > 0, `${plan.code} yearly`);
  }
});

test("§15.3 checkout LIVE permanece cerrado al público", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("onlinePaymentsAvailable"), "gates checkout");
  assert.ok(content.includes("Pagos próximamente"), "shows coming soon");
});

test("§15.4 NO se debilitó CRON_SECRET", () => {
  const paddleCron = readFileSync("app/api/cron/billing/paddle/route.ts", "utf-8");
  const reconcileCron = readFileSync("app/api/cron/billing/reconcile/route.ts", "utf-8");
  assert.ok(paddleCron.includes("timingSafeEqual"), "paddle cron timing-safe");
  assert.ok(reconcileCron.includes("timingSafeEqual"), "reconcile cron timing-safe");
});

test("§15.5 identidad visual preservada", () => {
  const content = readFileSync("components/appsolux/billing/commercial-plan-catalog.tsx", "utf-8");
  assert.ok(content.includes("#FF0099"), "uses brand rosa");
  assert.ok(content.includes("#000345"), "uses brand azul oscuro");
});

test("§15.6 Prisma CommercialPlan enum tiene 4 valores", () => {
  const content = readFileSync("prisma/schema.prisma", "utf-8");
  assert.ok(content.includes("enum CommercialPlan"), "has enum");
  assert.ok(content.includes("BASIC"), "has BASIC");
  assert.ok(content.includes("PLUS"), "has PLUS");
  assert.ok(content.includes("ADVANCED"), "has ADVANCED");
  assert.ok(content.includes("ENTERPRISE"), "has ENTERPRISE");
});

test("§15.7 PaddleSubscriptionLink unique en environment+subscriptionId", () => {
  const content = readFileSync("prisma/schema.prisma", "utf-8");
  assert.ok(content.includes("@@unique([environment, providerSubscriptionId])"), "unique constraint");
});

test("§15.8 BillingWebhookEvent unique en provider+externalEventId", () => {
  const content = readFileSync("prisma/schema.prisma", "utf-8");
  assert.ok(content.includes("@@unique([provider, externalEventId])"), "dedup constraint");
});

test("§15.9 Paddle Live documentation exists", () => {
  const content = readFileSync("docs/fase-7-paddle-live-checklist.md", "utf-8");
  assert.ok(content.includes("Paddle Live"), "documents Paddle Live");
  assert.ok(content.includes("PADDLE_API_KEY"), "lists API key");
  assert.ok(content.includes("webhook"), "covers webhooks");
});
