import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// §1 — SRI wizard status service
describe("§1 SRI wizard status service", () => {
  const servicePath = "lib/core/sri-wizard-status.ts";
  const source = readFileSync(servicePath, "utf-8");

  test("§1.1 service file exists and exports getSriWizardStatus", () => {
    assert.ok(existsSync(servicePath), "sri-wizard-status.ts exists");
    assert.ok(source.includes("export async function getSriWizardStatus"), "exports getSriWizardStatus");
  });

  test("§1.2 returns SriWizardStatus type with all step fields", () => {
    assert.ok(source.includes("export type SriWizardStatus"), "exports SriWizardStatus type");
    assert.ok(source.includes("step1:"), "has step1 field");
    assert.ok(source.includes("step2:"), "has step2 field");
    assert.ok(source.includes("step3:"), "has step3 field");
    assert.ok(source.includes("allComplete:"), "has allComplete field");
    assert.ok(source.includes("completedCount:"), "has completedCount field");
  });

  test("§1.3 step statuses are pending, complete, or error", () => {
    assert.ok(source.includes('export type SriWizardStepStatus = "pending" | "complete" | "error"'), "defines correct step status union");
  });

  test("§1.4 checks profile, signature readiness, and establishment/issuePoint/sequence", () => {
    assert.ok(source.includes("getSriSignatureReadiness"), "uses signature readiness");
    assert.ok(source.includes("sriTaxpayerProfile"), "queries taxpayer profile");
    assert.ok(source.includes("sriDocumentSequence"), "checks sequences");
  });

  test("§1.5 step2 returns error when signature is expired", () => {
    assert.ok(source.includes('step2Detail.isExpired ? "error"'), "step2 is error when expired");
  });

  test("§1.6 includes detail objects for each step", () => {
    assert.ok(source.includes("step1Detail"), "has step1Detail");
    assert.ok(source.includes("step2Detail"), "has step2Detail");
    assert.ok(source.includes("step3Detail"), "has step3Detail");
  });

  test("§1.7 uses server-only guard", () => {
    assert.ok(source.includes('@/lib/security/server-only'), "imports server-only");
  });
});

// §2 — Floating notification component
describe("§2 SRI setup notification", () => {
  const componentPath = "components/appsolux/sri/sri-setup-notification.tsx";
  const source = readFileSync(componentPath, "utf-8");

  test("§2.1 component file exists", () => {
    assert.ok(existsSync(componentPath), "sri-setup-notification.tsx exists");
  });

  test("§2.2 exports SriSetupNotification function", () => {
    assert.ok(source.includes("export function SriSetupNotification"), "exports SriSetupNotification");
  });

  test("§2.3 returns null when allComplete is true", () => {
    assert.ok(source.includes("wizardStatus.allComplete") && source.includes("return null"), "returns null when complete");
  });

  test("§2.4 links to wizard page", () => {
    assert.ok(source.includes("facturacionSriWizard"), "links to wizard route");
  });

  test("§2.5 shows step progress indicators", () => {
    assert.ok(source.includes("Datos fiscales"), "shows step 1 label");
    assert.ok(source.includes("Firma electrónica"), "shows step 2 label");
    assert.ok(source.includes("Establecimientos"), "shows step 3 label");
  });

  test("§2.6 shows error state for expired signature", () => {
    assert.ok(source.includes("firma electrónica necesita atención"), "shows error message for expired signature");
  });

  test("§2.7 notification is floating bottom-right with dismiss", () => {
    assert.ok(source.includes("fixed bottom"), "positioned fixed at bottom");
    assert.ok(source.includes("right-5") || source.includes("right-"), "positioned at right");
    assert.ok(source.includes("handleDismiss"), "has dismiss handler");
    assert.ok(source.includes("sessionStorage"), "persists dismiss in sessionStorage");
  });

  test("§2.8 button says Configurar ahora", () => {
    assert.ok(source.includes("Configurar ahora"), "button text matches spec");
  });
});

// §3 — Wizard page and shell
describe("§3 SRI wizard page", () => {
  const pagePath = "app/facturacion/sri/wizard/page.tsx";
  const shellPath = "components/appsolux/sri/sri-wizard-shell.tsx";

  test("§3.1 wizard page exists", () => {
    assert.ok(existsSync(pagePath), "wizard page.tsx exists");
  });

  test("§3.2 wizard shell component exists", () => {
    assert.ok(existsSync(shellPath), "sri-wizard-shell.tsx exists");
  });

  test("§3.3 wizard page uses DashboardShell", () => {
    const pageSource = readFileSync(pagePath, "utf-8");
    assert.ok(pageSource.includes("DashboardShell"), "uses DashboardShell");
  });

  test("§3.4 wizard page loads wizard status", () => {
    const pageSource = readFileSync(pagePath, "utf-8");
    assert.ok(pageSource.includes("getSriWizardStatus"), "calls getSriWizardStatus");
  });

  test("§3.5 wizard shell has 3 steps", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("Paso 1"), "has step 1 reference");
    assert.ok(shellSource.includes("Paso {activeStep}"), "dynamic step header");
    assert.ok(shellSource.includes('type WizardStep = 1 | 2 | 3'), "defines 3 steps");
  });

  test("§3.6 wizard shell has RUC lookup section", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("RucLookupSection"), "has RUC lookup section");
    assert.ok(shellSource.includes("taxpayer-lookup"), "calls taxpayer-lookup API");
  });

  test("§3.7 wizard shell has completion screen", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("CompletionScreen"), "has completion screen");
    assert.ok(shellSource.includes("Felicidades"), "has success message");
    assert.ok(shellSource.includes("PartyPopper"), "uses celebration icon");
  });

  test("§3.8 wizard shell uses existing form components", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("SriCompanyForm"), "reuses SriCompanyForm");
    assert.ok(shellSource.includes("SriSignatureUploadForm"), "reuses SriSignatureUploadForm");
    assert.ok(shellSource.includes("SriEmissionSetupForm"), "reuses SriEmissionSetupForm");
  });

  test("§3.9 completion screen links to POS and home", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("facturacionPos"), "links to POS");
    assert.ok(shellSource.includes("facturacion}"), "links to home");
    assert.ok(shellSource.includes("Emitir mi primera factura"), "has CTA for first invoice");
  });

  test("§3.10 signature upload has drag-and-drop", () => {
    const sigSource = readFileSync("components/appsolux/sri/sri-signature-upload-form.tsx", "utf-8");
    assert.ok(sigSource.includes("onDrop"), "has drop handler");
    assert.ok(sigSource.includes("onDragOver"), "has drag over handler");
    assert.ok(sigSource.includes("Arrastra tu certificado"), "has drag-and-drop instructions");
  });

  test("§3.11 wizard has step transitions", () => {
    const shellSource = readFileSync(shellPath, "utf-8");
    assert.ok(shellSource.includes("animate-in"), "has entry animation");
    assert.ok(shellSource.includes("fade-in"), "has fade animation");
  });
});

// §4 — Automations module
describe("§4 Automations module", () => {
  const pagePath = "app/facturacion/automations/page.tsx";

  test("§4.1 automations page exists", () => {
    assert.ok(existsSync(pagePath), "automations page.tsx exists");
  });

  test("§4.2 automations page includes SRI credentials section", () => {
    const source = readFileSync(pagePath, "utf-8");
    assert.ok(source.includes("SriCredentialsSection"), "reuses SriCredentialsSection");
  });

  test("§4.3 automations page shows available automations", () => {
    const source = readFileSync(pagePath, "utf-8");
    assert.ok(source.includes("Sincronización de ventas"), "shows sales sync");
    assert.ok(source.includes("Descarga de compras"), "shows purchase download");
    assert.ok(source.includes("Validaciones tributarias"), "shows tax validations");
  });

  test("§4.4 automations page requires session", () => {
    const source = readFileSync(pagePath, "utf-8");
    assert.ok(source.includes("requireDashboardSession"), "requires dashboard session");
  });

  test("§4.5 automations page shows connection states", () => {
    const source = readFileSync(pagePath, "utf-8");
    assert.ok(source.includes("credentialStatus"), "tracks credential connection status");
    assert.ok(source.includes("salesState"), "tracks sales sync state");
    assert.ok(source.includes("purchaseState"), "tracks purchase sync state");
    assert.ok(source.includes("Conectado al portal SRI"), "shows connected state");
    assert.ok(source.includes("Sin configurar"), "shows not configured state");
  });

  test("§4.6 automations page shows last sync timestamps", () => {
    const source = readFileSync(pagePath, "utf-8");
    assert.ok(source.includes("lastSync"), "displays last sync info");
    assert.ok(source.includes("formatRelative"), "formats timestamps relatively");
  });
});

// §5 — Navigation updates
describe("§5 Navigation updates", () => {
  test("§5.1 routes include wizard and automations", () => {
    const routesSource = readFileSync("config/routes.ts", "utf-8");
    assert.ok(routesSource.includes("facturacionSriWizard"), "has wizard route");
    assert.ok(routesSource.includes("facturacionAutomations"), "has automations route");
  });

  test("§5.2 sidebar includes Configuración SRI", () => {
    const sidebarSource = readFileSync("components/appsolux/layout/sidebar.tsx", "utf-8");
    assert.ok(sidebarSource.includes("Configuración SRI"), "sidebar has Configuración SRI");
    assert.ok(sidebarSource.includes("facturacionSriWizard"), "links to wizard");
  });

  test("§5.3 sidebar includes Automatizaciones", () => {
    const sidebarSource = readFileSync("components/appsolux/layout/sidebar.tsx", "utf-8");
    assert.ok(sidebarSource.includes("Automatizaciones"), "sidebar has Automatizaciones");
    assert.ok(sidebarSource.includes("facturacionAutomations"), "links to automations");
  });

  test("§5.4 Ambiente SRI removed from normal navigation", () => {
    const navSource = readFileSync("config/sri-tax-navigation.ts", "utf-8");
    assert.ok(!navSource.includes("Ambiente SRI"), "Ambiente SRI removed from navigation items");
  });

  test("§5.5 environment page still exists for direct access", () => {
    assert.ok(existsSync("app/facturacion/sri/environment"), "environment directory still exists");
  });

  test("§5.6 Credenciales SRI now links to automations", () => {
    const navSource = readFileSync("config/sri-tax-navigation.ts", "utf-8");
    assert.ok(navSource.includes('"/facturacion/automations"'), "credentials link points to automations");
  });
});

// §6 — Dashboard notification integration
describe("§6 Dashboard notification integration", () => {
  const pageSource = readFileSync("app/facturacion/page.tsx", "utf-8");

  test("§6.1 facturacion home imports wizard status", () => {
    assert.ok(pageSource.includes("getSriWizardStatus"), "imports getSriWizardStatus");
  });

  test("§6.2 facturacion home imports notification component", () => {
    assert.ok(pageSource.includes("SriSetupNotification"), "imports SriSetupNotification");
  });

  test("§6.3 notification is conditionally rendered", () => {
    assert.ok(pageSource.includes("sriWizard.allComplete"), "checks allComplete");
    assert.ok(pageSource.includes("<SriSetupNotification"), "renders notification");
  });
});

// §7 — Existing wizard remains functional
describe("§7 Existing SRI page compatibility", () => {
  test("§7.1 original SRI action center still exists", () => {
    assert.ok(existsSync("components/appsolux/sri/sri-action-center.tsx"), "sri-action-center.tsx exists");
  });

  test("§7.2 original /sri page still exists", () => {
    assert.ok(existsSync("app/sri/page.tsx"), "sri page exists");
  });

  test("§7.3 existing SRI component files are not removed", () => {
    const components = [
      "sri-company-form.tsx",
      "sri-signature-upload-form.tsx",
      "sri-emission-setup-form.tsx",
      "sri-module-shell.tsx",
    ];
    for (const component of components) {
      assert.ok(existsSync(resolve("components/appsolux/sri", component)), `${component} exists`);
    }
  });

  test("§7.4 all existing SRI pages remain", () => {
    const pages = [
      "app/sri/company/page.tsx",
      "app/sri/signature/page.tsx",
      "app/sri/establishments/page.tsx",
      "app/sri/issue-points/page.tsx",
      "app/sri/sequences/page.tsx",
      "app/sri/environment/page.tsx",
    ];
    for (const page of pages) {
      assert.ok(existsSync(page), `${page} exists`);
    }
  });
});

// §8 — Visual identity constraints
describe("§8 Visual identity", () => {
  test("§8.1 wizard shell uses facturom-primary brand colors", () => {
    const shellSource = readFileSync("components/appsolux/sri/sri-wizard-shell.tsx", "utf-8");
    assert.ok(shellSource.includes("facturom-primary"), "uses facturom-primary");
    assert.ok(shellSource.includes("facturom-bg"), "uses facturom-bg");
  });

  test("§8.2 notification uses facturom brand colors", () => {
    const notifSource = readFileSync("components/appsolux/sri/sri-setup-notification.tsx", "utf-8");
    assert.ok(notifSource.includes("facturom-primary"), "notification uses facturom-primary");
  });
});

// §9 — Multitenant safety
describe("§9 Multitenant safety", () => {
  test("§9.1 wizard status uses tenantId parameter", () => {
    const source = readFileSync("lib/core/sri-wizard-status.ts", "utf-8");
    assert.ok(source.includes("tenantId: string"), "accepts tenantId parameter");
    assert.ok(source.includes("where: { tenantId }"), "filters by tenantId");
  });

  test("§9.2 wizard page uses requireDashboardSession", () => {
    const pageSource = readFileSync("app/facturacion/sri/wizard/page.tsx", "utf-8");
    assert.ok(pageSource.includes("requireDashboardSession"), "requires dashboard session");
  });

  test("§9.3 automations page uses requireDashboardSession", () => {
    const pageSource = readFileSync("app/facturacion/automations/page.tsx", "utf-8");
    assert.ok(pageSource.includes("requireDashboardSession"), "requires dashboard session");
  });
});
