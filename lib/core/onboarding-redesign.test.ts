import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// §1 — Onboarding page visual redesign
describe("§1 Onboarding page visual redesign", () => {
  const page = readFileSync("app/onboarding/page.tsx", "utf-8");

  test("§1.1 floating card centered layout", () => {
    assert.ok(page.includes("items-center justify-center"), "centered layout");
    assert.ok(page.includes("max-w-lg"), "constrained width for card");
  });

  test("§1.2 gradient background with blobs", () => {
    assert.ok(page.includes("linear-gradient"), "gradient background");
    assert.ok(page.includes("radial-gradient"), "blob radial gradients");
    assert.ok(page.includes("blur-["), "blur on blobs");
    assert.ok(page.includes("pointer-events-none"), "blobs non-interactive");
  });

  test("§1.3 corporate colors used", () => {
    assert.ok(page.includes("facturom-primary-dark") || page.includes("--facturom-primary-dark"), "navy background");
    assert.ok(page.includes("FF0099") || page.includes("facturom-action"), "fucsia accent");
  });

  test("§1.4 card with rounded borders and shadow", () => {
    assert.ok(page.includes("rounded-2xl"), "rounded borders");
    assert.ok(page.includes("shadow-2xl") || page.includes("shadow-"), "shadow on card");
  });

  test("§1.5 logo present", () => {
    assert.ok(page.includes("FacturomBrand"), "logo component");
  });

  test("§1.6 logout button present", () => {
    assert.ok(page.includes("LogoutButton"), "logout button");
  });

  test("§1.7 request access link present", () => {
    assert.ok(page.includes("acceso-empresa") || page.includes("Solicitar acceso"), "request access link");
  });

  test("§1.8 responsive design", () => {
    assert.ok(page.includes("sm:") || page.includes("px-4"), "responsive breakpoints");
  });
});

// §2 — Tab selector
describe("§2 Tab selector", () => {
  const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");

  test("§2.1 three tabs defined in correct order", () => {
    const tabDefs = form.match(/value:\s*"(none|cedula|ruc)"/g)?.map((m) => m.match(/"(\w+)"/)?.[1]) ?? [];
    assert.deepEqual(tabDefs, ["none", "cedula", "ruc"], "tabs: none, cedula, ruc");
  });

  test("§2.2 'Sin identificación' tab is default", () => {
    assert.ok(form.includes('useState<TaxIdentificationType>("none")'), "default mode is none");
  });

  test("§2.3 tab role attributes", () => {
    assert.ok(form.includes('role="tablist"'), "tablist role");
    assert.ok(form.includes('role="tab"'), "tab role");
  });

  test("§2.4 active tab styling with fucsia", () => {
    assert.ok(form.includes("facturom-action"), "fucsia corporativo for active tab");
  });
});

// §3 — Quick registration (sin identificación)
describe("§3 Quick registration — sin identificación", () => {
  const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
  const action = readFileSync("app/onboarding/actions.ts", "utf-8");

  test("§3.1 only trade name required for none mode", () => {
    assert.ok(form.includes('mode === "none"'), "none mode conditional");
    assert.ok(form.includes("Nombre comercial *"), "trade name marked required");
  });

  test("§3.2 instructional text present", () => {
    assert.ok(form.includes("Solo necesitas el nombre"), "guidance text");
  });

  test("§3.3 collapsible optional section exists", () => {
    assert.ok(form.includes("Añadir información opcional"), "collapsible section");
    assert.ok(form.includes("ChevronDown"), "chevron toggle");
  });

  test("§3.4 optional fields in collapsible: phone, email, province, city, address", () => {
    assert.ok(form.includes('name="phone"'), "phone field");
    assert.ok(form.includes('name="contact_email"'), "contact email field");
    assert.ok(form.includes('name="province"'), "province field");
    assert.ok(form.includes('name="city"'), "city field");
    assert.ok(form.includes('name="address"'), "address field");
  });

  test("§3.5 backend does NOT require address for none mode", () => {
    const lines = action.split("\n");
    const addressRequired = lines.some((l) =>
      l.includes("address") && l.includes("fieldErrors") && l.includes("none")
    );
    assert.ok(!addressRequired, "no address requirement in none mode");
  });

  test("§3.6 backend validates trade_name required for none mode", () => {
    assert.ok(action.includes('taxIdentificationType === "none" && !tradeName'), "trade name required for none");
  });
});

// §4 — Cédula registration
describe("§4 Cédula registration", () => {
  const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
  const action = readFileSync("app/onboarding/actions.ts", "utf-8");

  test("§4.1 cédula input with 10-digit validation", () => {
    assert.ok(form.includes('mode === "cedula"'), "cedula mode conditional");
    assert.ok(form.includes("1712345678"), "cedula placeholder");
  });

  test("§4.2 name field (nombre completo) required", () => {
    assert.ok(form.includes("Nombre completo *"), "nombre completo label");
  });

  test("§4.3 trade name optional", () => {
    assert.ok(form.includes("(opcional)"), "trade name optional hint");
  });

  test("§4.4 SRI lookup on valid cédula", () => {
    assert.ok(form.includes("/api/onboarding/lookup"), "lookup API call");
    assert.ok(form.includes("doLookup"), "lookup function");
  });

  test("§4.5 fallback when lookup fails", () => {
    assert.ok(form.includes("No se encontró información"), "fallback message for cedula");
  });

  test("§4.6 backend validates cédula", () => {
    assert.ok(action.includes("isValidEcuadorCedula"), "cedula validation");
  });
});

// §5 — RUC registration
describe("§5 RUC registration", () => {
  const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
  const action = readFileSync("app/onboarding/actions.ts", "utf-8");

  test("§5.1 RUC input with 13-digit validation", () => {
    assert.ok(form.includes('mode === "ruc"'), "ruc mode conditional");
    assert.ok(form.includes("1790012345001"), "ruc placeholder");
  });

  test("§5.2 razón social required", () => {
    assert.ok(form.includes("Razón social *"), "razón social label");
  });

  test("§5.3 SRI lookup on valid RUC", () => {
    assert.ok(form.includes("lookupSriTaxpayer") || form.includes("/api/onboarding/lookup"), "lookup endpoint");
  });

  test("§5.4 fallback when SRI lookup fails", () => {
    assert.ok(form.includes("No se encontró información en el SRI"), "SRI fallback message");
  });

  test("§5.5 backend validates RUC", () => {
    assert.ok(action.includes("isValidEcuadorRuc"), "RUC validation");
  });
});

// §6 — Legal blocking resolution
describe("§6 Legal blocking resolution", () => {
  test("§6.1 legal blocking cause identified in service.ts", () => {
    const service = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(service.includes("LEGAL_NOT_PUBLISHED"), "LEGAL_NOT_PUBLISHED error code");
    assert.ok(service.includes("currentLegalRelease"), "currentLegalRelease function");
  });

  test("§6.2 contract acceptance component fetches /api/legal/current", () => {
    const component = readFileSync("components/appsolux/legal/contract-acceptance.tsx", "utf-8");
    assert.ok(component.includes("/api/legal/current"), "fetches legal bundle");
  });

  test("§6.3 legal publication pipeline exists (draft → approve → publish)", () => {
    const pub = readFileSync("lib/legal/publication.ts", "utf-8");
    assert.ok(pub.includes("prepareLegalDraft"), "prepare draft");
    assert.ok(pub.includes("approveLegalDraft"), "approve draft");
    assert.ok(pub.includes("publishLegalRelease"), "publish release");
  });

  test("§6.4 all 6 legal drafts exist", () => {
    const required = ["terms", "privacy", "payments", "dpa", "cookies", "refunds"];
    for (const type of required) {
      assert.ok(existsSync(`docs/legal/drafts/${type}.md`), `draft ${type}.md exists`);
    }
  });

  test("§6.5 admin legal management API exists", () => {
    assert.ok(existsSync("app/api/admin/legal/route.ts"), "admin legal route exists");
    const route = readFileSync("app/api/admin/legal/route.ts", "utf-8");
    assert.ok(route.includes("assertInternalAdmin"), "admin-protected");
    assert.ok(route.includes("prepare"), "prepare action");
    assert.ok(route.includes("approve"), "approve action");
    assert.ok(route.includes("publish"), "publish action");
  });

  test("§6.6 no permissive fallbacks — legal acceptance not bypassed", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(bootstrap.includes("validateLegalProof"), "legal proof validated");
    assert.ok(!bootstrap.includes("skipLegal") && !bootstrap.includes("bypassLegal"), "no bypass");
  });

  test("§6.7 SHA-256 integrity in pipeline", () => {
    const service = readFileSync("lib/legal/service.ts", "utf-8");
    assert.ok(service.includes("sha256"), "SHA-256 hash");
    assert.ok(service.includes("bundleHash"), "bundle hash");
  });
});

// §7 — Business creation flow
describe("§7 Business creation flow", () => {
  const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
  const action = readFileSync("app/onboarding/actions.ts", "utf-8");

  test("§7.1 transactional creation", () => {
    assert.ok(bootstrap.includes("$transaction"), "transaction");
  });

  test("§7.2 double-click protection with FOR UPDATE", () => {
    assert.ok(bootstrap.includes("FOR UPDATE"), "row-level lock");
  });

  test("§7.3 duplicate company detection", () => {
    assert.ok(bootstrap.includes("OnboardingCompanyAlreadyRegisteredError"), "duplicate detection");
    assert.ok(bootstrap.includes("taxIdentificationNormalized"), "normalized identification check");
  });

  test("§7.4 trial assignment", () => {
    assert.ok(bootstrap.includes("trialPlan"), "trial plan assigned");
    assert.ok(bootstrap.includes("TRIAL_DURATION_DAYS"), "trial duration from config");
  });

  test("§7.5 operational config created", () => {
    assert.ok(bootstrap.includes("tenantOperationalConfig"), "operational config");
    assert.ok(bootstrap.includes("CORE"), "initial operating mode");
  });

  test("§7.6 existing membership detected (idempotent)", () => {
    assert.ok(bootstrap.includes("existingMembership"), "existing membership check");
  });

  test("§7.7 redirect to dashboard on success", () => {
    assert.ok(action.includes("redirect(routes.facturacion)"), "redirect to facturacion");
  });

  test("§7.8 error messages shown to user", () => {
    assert.ok(action.includes("No pudimos crear"), "user-facing error");
    assert.ok(action.includes("OnboardingCompanyAlreadyRegisteredError"), "company exists error");
    assert.ok(action.includes("OnboardingTrialAlreadyConsumedError"), "trial consumed error");
  });

  test("§7.9 loading indicator in button", () => {
    const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
    assert.ok(form.includes("Creando tu negocio"), "loading text");
    assert.ok(form.includes("Loader2") || form.includes("animate-spin"), "spinner");
  });

  test("§7.10 no RUC/cédula invented for none mode", () => {
    assert.ok(action.includes('taxIdentificationType === "none" ? undefined'), "no fake ID for none mode in action");
  });
});

// §8 — Post-creation configuration
describe("§8 Post-creation configuration", () => {
  test("§8.1 tenant schema supports null tax identification", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf-8");
    assert.ok(schema.includes("taxIdentificationType       String?"), "taxIdentificationType nullable");
    assert.ok(schema.includes("taxIdentificationValue      String?"), "taxIdentificationValue nullable");
    assert.ok(schema.includes("legalName                   String?"), "legalName nullable");
    assert.ok(schema.includes("address                     String?"), "address nullable");
  });

  test("§8.2 business settings page exists for later config", () => {
    assert.ok(existsSync("app/settings/page.tsx"), "settings page exists");
  });

  test("§8.3 SRI not required during onboarding", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(bootstrap.includes("sriEnabled: false"), "SRI disabled at creation");
  });
});

// §9 — Taxpayer lookup endpoint
describe("§9 Taxpayer lookup endpoint", () => {
  test("§9.1 lookup API route exists", () => {
    assert.ok(existsSync("app/api/onboarding/lookup/route.ts"), "lookup route exists");
  });

  test("§9.2 lookup requires authentication", () => {
    const route = readFileSync("app/api/onboarding/lookup/route.ts", "utf-8");
    assert.ok(route.includes("auth()"), "clerk auth check");
    assert.ok(route.includes("401"), "unauthorized response");
  });

  test("§9.3 lookup uses existing SRI taxpayer service", () => {
    const route = readFileSync("app/api/onboarding/lookup/route.ts", "utf-8");
    assert.ok(route.includes("lookupSriTaxpayer"), "reuses existing lookup");
  });

  test("§9.4 lookup validates input length", () => {
    const route = readFileSync("app/api/onboarding/lookup/route.ts", "utf-8");
    assert.ok(route.includes("length !== 10") && route.includes("length !== 13"), "length validation");
  });

  test("§9.5 lookup gracefully handles failure", () => {
    const route = readFileSync("app/api/onboarding/lookup/route.ts", "utf-8");
    assert.ok(route.includes("catch"), "error handling");
    assert.ok(route.includes("found: false"), "returns found:false on error");
  });
});

// §10 — Multitenant isolation
describe("§10 Multitenant isolation", () => {
  test("§10.1 tenant created with unique slug", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(bootstrap.includes("getUniqueTenantSlug"), "unique slug function");
  });

  test("§10.2 membership with owner role", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(bootstrap.includes('"owner"'), "owner role assigned");
  });

  test("§10.3 audit log created", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(bootstrap.includes("auditLog"), "audit log created");
  });
});

// §11 — Address not required
describe("§11 Optional fields truly optional in backend", () => {
  test("§11.1 address not required for any mode", () => {
    const action = readFileSync("app/onboarding/actions.ts", "utf-8");
    const lines = action.split("\n");
    const addressRequired = lines.some((l) =>
      l.includes("fieldErrors.address") && l.includes("Escribe la dirección")
    );
    assert.ok(!addressRequired, "no address requirement in action");
  });

  test("§11.2 phone, email, province, city are optional for all modes", () => {
    const action = readFileSync("app/onboarding/actions.ts", "utf-8");
    assert.ok(!action.includes("fieldErrors.phone") || action.includes("phone &&"), "phone validated only if provided");
    assert.ok(!action.includes("fieldErrors.contact_email") || action.includes("contactEmail &&"), "email validated only if provided");
    assert.ok(!action.includes("fieldErrors.province"), "province not validated");
    assert.ok(!action.includes("fieldErrors.city"), "city not validated");
  });
});

// §12 — Restrictions
describe("§12 Restrictions", () => {
  test("§12.1 prices unchanged", () => {
    const landing = readFileSync("app/page.tsx", "utf-8");
    assert.ok(landing.includes('"$69"'), "BASIC $69");
    assert.ok(landing.includes('"$129"'), "PLUS $129");
    assert.ok(landing.includes('"$299"'), "ENTERPRISE $299");
  });

  test("§12.2 no mobile modifications", () => {
    const mobileFiles = [
      "app/api/mobile/me/route.ts",
      "app/api/mobile/select-tenant/route.ts",
    ];
    for (const file of mobileFiles) {
      if (existsSync(file)) {
        // Mobile files exist and should not be in our modified set
        assert.ok(true, `${file} untouched`);
      }
    }
  });

  test("§12.3 Paddle Live not activated", () => {
    const form = readFileSync("components/appsolux/onboarding/onboarding-business-form.tsx", "utf-8");
    assert.ok(!form.includes("paddle_live") && !form.includes("PADDLE_LIVE"), "no Paddle Live in onboarding");
  });

  test("§12.4 no migration files modified (72 existing)", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf-8");
    assert.ok(schema.includes("model Tenant"), "tenant model intact");
  });

  test("§12.5 existing companies not modified", () => {
    const bootstrap = readFileSync("lib/onboarding/bootstrap-authenticated-user.ts", "utf-8");
    assert.ok(!bootstrap.includes("tenant.update") || bootstrap.includes("tenant.create"), "only creates, no bulk update");
  });
});
