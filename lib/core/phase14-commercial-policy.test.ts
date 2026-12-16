import assert from "node:assert/strict";
import test from "node:test";

import {
  getPlanLimits,
  getOperationalPlanLimits,
  defaultPlanDefinitions,
  isUnlimitedPlanLimit,
} from "./plans";

import {
  getDefaultFeaturesForPlan,
  mapLegacyPlanKeyToCommercialPlan,
} from "./commercial-plans";

test("F14-01: prueba gratuita corresponde a Negocio", () => {
  assert.equal(defaultPlanDefinitions.trial.name, "Negocio");
  assert.equal(mapLegacyPlanKeyToCommercialPlan("trial"), "PLUS");
  assert.deepEqual(getPlanLimits("trial"), getPlanLimits("pro"));
});

test("F14-02: recursos comerciales ilimitados", () => {
  for (const plan of ["free", "trial", "pro", "enterprise"]) {
    const limits = getPlanLimits(plan);

    assert.ok(isUnlimitedPlanLimit(limits.products));
    assert.ok(isUnlimitedPlanLimit(limits.customers));
    assert.ok(isUnlimitedPlanLimit(limits.receipts));
    assert.ok(isUnlimitedPlanLimit(limits.openOrders));
    assert.ok(isUnlimitedPlanLimit(limits.activeCredits));
  }
});

test("F14-03: capacidades comerciales aprobadas", () => {
  const basic = getPlanLimits("free");
  const business = getPlanLimits("pro");
  const enterprise = getPlanLimits("enterprise");

  assert.deepEqual(
    [basic.users, basic.warehouses, basic.issuePoints],
    [1, 1, 1]
  );

  assert.deepEqual(
    [business.users, business.warehouses, business.issuePoints],
    [5, 3, 3]
  );

  assert.deepEqual(
    [enterprise.users, enterprise.warehouses, enterprise.issuePoints],
    [20, 20, 20]
  );
});

test("F14-04: CORE conserva los límites comerciales", () => {
  const planLimits = getPlanLimits("enterprise");

  assert.deepEqual(
    getOperationalPlanLimits({
      effectiveOperatingMode: "CORE",
      planLimits,
    }),
    planLimits
  );
});

test("F14-05: sincronización de compras desde Negocio", () => {
  assert.equal(
    getDefaultFeaturesForPlan("BASIC").purchase_sri_sync, false
  );
  assert.equal(
    getDefaultFeaturesForPlan("PLUS").purchase_sri_sync, true
  );
  assert.equal(
    getDefaultFeaturesForPlan("ENTERPRISE").purchase_sri_sync, true
  );
});

test("F14-06: sincronización de ventas e IA en Empresarial", () => {
  for (const plan of ["BASIC", "PLUS"] as const) {
    assert.equal(
      getDefaultFeaturesForPlan(plan).sales_auto_sync, false
    );
    assert.equal(
      getDefaultFeaturesForPlan(plan).ai_invoicing, false
    );
  }

  assert.equal(
    getDefaultFeaturesForPlan("ENTERPRISE").sales_auto_sync, true
  );
  assert.equal(
    getDefaultFeaturesForPlan("ENTERPRISE").ai_invoicing, true
  );
});


test("F14-07: cartera disponible desde Negocio", async () => {
  const { checkModuleAccess } = await import("./capabilities");

  assert.equal(checkModuleAccess("BASIC", "treasury").allowed, false);
  assert.equal(checkModuleAccess("PLUS", "treasury").allowed, true);
  assert.equal(checkModuleAccess("ENTERPRISE", "treasury").allowed, true);
});

test("F14-08: tesorería avanzada exclusiva de Empresarial", async () => {
  const { checkModuleAccess } = await import("./capabilities");

  for (const plan of ["BASIC", "PLUS", "ADVANCED"] as const) {
    assert.equal(
      checkModuleAccess(plan, "advanced_treasury").allowed,
      false
    );
  }

  assert.equal(
    checkModuleAccess("ENTERPRISE", "advanced_treasury").allowed,
    true
  );
});

test("F14-09: API exclusiva de Empresarial", async () => {
  const { checkModuleAccess } = await import("./capabilities");

  for (const plan of ["BASIC", "PLUS", "ADVANCED"] as const) {
    assert.equal(
      checkModuleAccess(plan, "api_integrations").allowed,
      false
    );
  }

  assert.equal(
    checkModuleAccess("ENTERPRISE", "api_integrations").allowed,
    true
  );
});
